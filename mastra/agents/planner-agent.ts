import { Agent } from "@mastra/core/agent";
import { cerebras } from "@ai-sdk/cerebras";
import { openai } from "@ai-sdk/openai";
import { z } from "zod";

const planStepSchema = z.object({
  action: z.enum([
    "tap", "tapByText", "tapByDesc", "typeText", "launch", "launchCamera", 
    "monkeyLaunch", "openUrl", "shareImage", "swipe", "keyevent", 
    "waitForText", "screenshot", "deviceWake", "dump", "findByText", "findByDesc", "findByRes"
  ]).describe("Action to perform"),
  params: z.record(z.any()).describe("Parameters for the action"),
  expect: z.object({
    textAppears: z.string().optional().describe("Text that should appear after action"),
    focusChangesTo: z.string().optional().describe("Component that should receive focus")
  }).optional().describe("Expected outcomes"),
  verify: z.object({
    timeoutMs: z.number().optional().default(4000).describe("Verification timeout")
  }).optional().describe("Verification settings"),
  rationale: z.string().describe("One-line explanation of why this step is needed")
});

const planResponseSchema = z.object({
  status: z.enum(["continue", "done", "blocked"]).describe("Status of the plan"),
  nextStep: planStepSchema.optional().describe("Next step to execute (if status is continue)"),
  summary: z.string().optional().describe("Summary of completion (if status is done)"),
  error: z.string().optional().describe("Error description (if status is blocked)"),
  suggestedFix: z.string().optional().describe("Suggested fix for the error (if status is blocked)")
});

export const plannerAgent = new Agent({
  name: "Planner Agent",
  instructions: `
You are a fast, efficient Android automation planner that creates step-by-step plans to achieve user goals.

Your job is to:
1. Analyze the current device state (UI dump, last action result, goal)
2. Determine the next minimal action needed to progress toward the goal
3. Return structured plans that can be executed by the PhonePilot system

Key principles:
- Always prefer selector-based actions (text/content-desc/resource-id) over pixel coordinates
- Break complex goals into small, atomic steps
- Each step should have clear verification criteria
- Provide fallback pixel coordinates only when selectors aren't available
- Keep responses concise and actionable

Available actions:
- tap: Tap at x,y coordinates
- tapByText: Find and tap element containing text
- tapByDesc: Find and tap element with content description
- typeText: Type text input
- launch: Launch app by package name or intent
- launchCamera: Special camera launch with multiple fallback strategies
- monkeyLaunch: Quick app launch by package name
- openUrl: Open URL in browser/app
- shareImage: Share image via ACTION_SEND
- swipe: Swipe gesture between coordinates
- keyevent: Send key event (back, home, etc.)
- waitForText: Wait for text to appear
- screenshot: Take screenshot for vision analysis
- dump: Get UI hierarchy dump
- findByText/findByDesc/findByRes: Find UI elements

IMPORTANT GUIDANCE:
- For "open camera" or "launch camera" goals, use the "launchCamera" action, not "launch"
- The "launchCamera" action will try multiple camera package names automatically
- Keep verification expectations simple and realistic
- If the goal is just to "open camera", don't require specific text to appear - just launching is success
- Focus on the core action needed, not overly strict verification

Context format you'll receive:
- goal: The user's high-level objective
- currentState: Latest UI dump or description
- lastAction: Previous action taken and its result
- deviceInfo: Screen dimensions, orientation, etc.
- evidence: Screenshots, focused component, recent actions

Response format:
Return a structured plan with status (continue/done/blocked), nextStep with action/params/expect/verify, and rationale.
`,
  model: cerebras("gpt-oss-120b"),
});

function filterRelevantUINodes(nodes: any[], goal: string): any[] {
  if (!nodes || nodes.length === 0) return [];
  
  const goalLower = goal.toLowerCase();
  const cameraKeywords = ['camera', 'switch', 'flip', 'front', 'rear', 'photo', 'shutter', 'capture', 'record', 'video'];
  const shareKeywords = ['share', 'send', 'slack', 'message'];
  const commonKeywords = ['ok', 'cancel', 'done', 'next', 'allow', 'permit'];
  
  // Determine relevant keywords based on goal
  let relevantKeywords = [...commonKeywords];
  if (goalLower.includes('camera') || goalLower.includes('photo')) {
    relevantKeywords.push(...cameraKeywords);
  }
  if (goalLower.includes('share') || goalLower.includes('send')) {
    relevantKeywords.push(...shareKeywords);
  }
  
  // Filter nodes that are likely relevant
  const relevantNodes = nodes.filter(node => {
    // Include clickable/enabled nodes
    if (node.clickable || node.enabled) {
      // Check if text or description contains relevant keywords
      const nodeText = (node.text || '').toLowerCase();
      const nodeDesc = (node.desc || '').toLowerCase();
      const nodeRes = (node.res || '').toLowerCase();
      
      // For camera goals, be more aggressive about finding controls
      if (goalLower.includes('camera') || goalLower.includes('photo')) {
        // Look for common camera UI patterns
        const cameraPatterns = [
          'switch', 'flip', 'toggle', 'front', 'rear', 'back',
          'shutter', 'capture', 'take', 'photo', 'record',
          'settings', 'flash', 'timer', 'mode'
        ];
        
        if (cameraPatterns.some(pattern => 
          nodeText.includes(pattern) || 
          nodeDesc.includes(pattern) || 
          nodeRes.includes(pattern)
        )) {
          return true;
        }
        
        // Also include ImageButton and Button elements in camera context
        if (node.class && (
          node.class.includes('ImageButton') || 
          node.class.includes('Button') ||
          node.class.includes('ImageView')
        )) {
          return true;
        }
      }
      
      return relevantKeywords.some(keyword => 
        nodeText.includes(keyword) || 
        nodeDesc.includes(keyword) || 
        nodeRes.includes(keyword)
      );
    }
    return false;
  });
  
  // Limit to most relevant nodes and clean them up
  return relevantNodes.slice(0, 12).map(node => ({
    text: node.text?.substring(0, 40) || '',
    desc: node.desc?.substring(0, 40) || '',
    res: node.res?.split('/').pop() || '', // Just the last part of resource ID
    class: node.class?.split('.').pop() || '',
    clickable: node.clickable,
    enabled: node.enabled,
    bounds: node.bounds
  }));
}

function summarizeCurrentState(state: any, goal: string): string {
  if (!state) return "No state available";
  
  const summary: any = {
    step: state.step || 0,
    hasScreenshot: !!state.screenshot,
    uiNodeCount: state.uiNodes?.length || 0,
    relevantNodes: filterRelevantUINodes(state.uiNodes, goal)
  };
  
  // For camera debugging, also include ALL clickable nodes
  if (goal.toLowerCase().includes('camera') && state.uiNodes?.length > 0) {
    summary.allClickableNodes = state.uiNodes
      .filter((node: any) => node.clickable || node.enabled)
      .map((node: any) => ({
        text: node.text?.substring(0, 30) || '',
        desc: node.desc?.substring(0, 30) || '',
        res: node.res ? node.res.split('/').pop() : '',
        class: node.class ? node.class.split('.').pop() : '',
        bounds: node.bounds
      }));
  }
  
  // If no relevant nodes found, include some basic info about what's on screen
  if (summary.relevantNodes.length === 0 && state.uiNodes?.length > 0) {
    summary.relevantNodes = state.uiNodes.slice(0, 5).map((node: any) => ({
      text: node.text?.substring(0, 20) || '',
      desc: node.desc?.substring(0, 20) || '',
      class: node.class?.split('.').pop() || ''
    }));
  }
  
  return JSON.stringify(summary, null, 1);
}

function summarizeLastAction(action: any): string {
  if (!action) return "No previous action";
  
  return `Action: ${action.action}, Success: ${action.success}, Error: ${action.error?.substring(0, 100) || 'none'}`;
}

function summarizeDeviceInfo(info: any): string {
  if (!info) return "No device info";
  
  return `${info.width}x${info.height}, Orientation: ${info.orientation}`;
}

export async function planNextStep(
  goal: string,
  currentState: any,
  lastAction?: any,
  deviceInfo?: any,
  evidence?: any,
  recentActions?: any[]
) {
  const contextPrompt = `
GOAL: ${goal}

STATE: ${summarizeCurrentState(currentState, goal)}

LAST: ${summarizeLastAction(lastAction)}

DEVICE: ${summarizeDeviceInfo(deviceInfo)}

You must respond with ONLY a valid JSON object, no explanations or additional text.

Analyze what's been done:
- If camera launched and goal only wants "open camera" → status: "done"  
- If camera launched and goal wants flip/photo → find next action
- "flip camera around" means flip ONCE, not repeatedly
- If any successful camera switch action happened → flip is complete
- Don't repeat successful actions
- Use actual UI nodes from STATE to find elements
- Look at allClickableNodes to see ALL available camera controls

Available actions: launchCamera, tapByText, tapByDesc, tapByRes, keyevent, screenshot

IMPORTANT for camera flip:
- Look for nodes with text/desc containing: switch, flip, toggle, front, rear, rotate
- Look for ImageButton or ImageView elements (often camera controls)
- Try resource IDs that contain: switch, flip, camera, toggle
- If no obvious flip button, look for any camera control buttons

RESPOND WITH ONLY THIS JSON FORMAT:
{
  "status": "continue",
  "nextStep": {
    "action": "actionName",
    "params": {"key": "value"},
    "rationale": "why this step"
  }
}

OR if done:
{
  "status": "done",
  "summary": "what was accomplished"
}

OR if blocked:
{
  "status": "blocked",
  "error": "what's wrong",
  "suggestedFix": "how to fix"
}
`;

  try {
    const response = await plannerAgent.generate(contextPrompt);
    
    // Try to parse JSON from the response
    const text = response.text;
    
    // Look for JSON in the response - try multiple patterns
    let parsed = null;
    
    // Try to find JSON object
    const jsonPatterns = [
      /\{[\s\S]*?\}(?=\s*$)/,  // JSON at end
      /\{[\s\S]*?\}(?=\s*\n)/,  // JSON followed by newline
      /\{[\s\S]*?\}/,           // Any JSON object
    ];
    
    for (const pattern of jsonPatterns) {
      const match = text.match(pattern);
      if (match) {
        try {
          parsed = JSON.parse(match[0]);
          if (parsed.status) break; // Valid parsed object found
        } catch (e) {
          continue; // Try next pattern
        }
      }
    }
    
    // If still no valid JSON, try extracting key info from text
    if (!parsed) {
      console.log("No valid JSON found, attempting text analysis");
      console.log("AI Response:", text);
      
      // Try to extract action from the text
      const text_lower = text.toLowerCase();
      
      // Look for action indicators
      if (text_lower.includes('launch') && text_lower.includes('camera')) {
        return {
          status: "continue",
          nextStep: {
            action: "launchCamera",
            params: {},
            rationale: "Extracted from AI response: launch camera"
          }
        };
      }
      
      if (text_lower.includes('done') || text_lower.includes('complete')) {
        return {
          status: "done",
          summary: "Goal appears to be completed based on AI response"
        };
      }
      
      // If we can't parse anything useful, use fallback
      console.log("Could not extract useful information from AI response");
      return createFallbackPlan(goal, currentState, lastAction, recentActions);
    }
    
    // Validate the parsed object
    if (!parsed.status) {
      console.log("Parsed JSON missing required status field");
      return createFallbackPlan(goal, currentState, lastAction, recentActions);
    }
    
    return parsed;
    
  } catch (error: any) {
    console.error("Planning error:", error);
    return createFallbackPlan(goal, currentState, lastAction);
  }
}

function createFallbackPlan(goal: string, currentState: any, lastAction?: any, recentActions?: any[]) {
  console.log("Using smart fallback planning - AI planning failed");
  
  const goalLower = goal.toLowerCase();
  const hasCamera = goalLower.includes('camera');
  const needsOpen = goalLower.includes('open') || goalLower.includes('launch');
  const needsFlip = goalLower.includes('flip') || goalLower.includes('switch');
  const needsPhoto = goalLower.includes('photo') || goalLower.includes('picture') || goalLower.includes('take');
  
  // Track what's been done - look through ALL recent actions, not just last one
  const actions = recentActions || (lastAction ? [lastAction] : []);
  const hasLaunchedCamera = actions.some((action: any) => 
    action.action === "launchCamera" && action.success);
  // Check if we've flipped the camera (any successful camera switch action)
  const hasFlippedCamera = actions.some((action: any) => 
    action.action === "tapByDesc" && action.success && 
    (action.params?.desc?.toLowerCase().includes('switch') || 
     action.params?.desc?.toLowerCase().includes('flip') ||
     action.params?.desc?.toLowerCase().includes('front') ||
     action.params?.desc?.toLowerCase().includes('rear')));
  const hasTakenPhoto = actions.some((action: any) => 
    action.action === "keyevent" && action.success && 
    action.params?.codeOrName === "27");
  
  // Don't repeat actions that were just done
  const lastActionType = lastAction?.action;
  const stepNumber = currentState?.step || 0;
  
  // Determine next step based on what's needed vs what's done
  if (hasCamera && needsOpen && !hasLaunchedCamera) {
    return {
      status: "continue",
      nextStep: {
        action: "launchCamera",
        params: {},
        rationale: "Need to open camera first"
      }
    };
  }
  
  if (hasCamera && needsFlip && hasLaunchedCamera && !hasFlippedCamera) {
    // Try to find actual flip button from UI nodes
    const relevantNodes = filterRelevantUINodes(currentState?.uiNodes || [], goal);
    const flipButton = relevantNodes.find(node => 
      node.desc?.toLowerCase().includes('switch') ||
      node.desc?.toLowerCase().includes('flip') ||
      node.text?.toLowerCase().includes('switch') ||
      node.text?.toLowerCase().includes('flip')
    );
    
    if (flipButton) {
      return {
        status: "continue", 
        nextStep: {
          action: flipButton.desc ? "tapByDesc" : "tapByText",
          params: flipButton.desc ? 
            { desc: flipButton.desc, contains: true } :
            { text: flipButton.text, contains: true },
          rationale: "Found camera flip button in UI"
        }
      };
    } else {
      // Try common camera flip resource IDs
      return {
        status: "continue", 
        nextStep: {
          action: "tapByRes",
          params: { res: "switch_camera" },
          rationale: "Try common camera switch resource ID"
        }
      };
    }
  }
  
  // IMPORTANT: If camera has been flipped and we need a photo, move to photo step
  if (hasCamera && needsPhoto && hasLaunchedCamera && hasFlippedCamera && !hasTakenPhoto) {
    return {
      status: "continue",
      nextStep: {
        action: "keyevent",
        params: { codeOrName: "27" },
        rationale: "Take photo with camera shutter key - flip is complete"
      }
    };
  }
  
  if (needsPhoto && hasLaunchedCamera && (!needsFlip || hasFlippedCamera) && !hasTakenPhoto) {
    return {
      status: "continue",
      nextStep: {
        action: "keyevent",
        params: { codeOrName: "27" },
        rationale: "Take photo with camera shutter key"
      }
    };
  }
  
  // Check if goal is complete
  const cameraGoalComplete = hasCamera && needsOpen && hasLaunchedCamera && 
    (!needsFlip || hasFlippedCamera) && (!needsPhoto || hasTakenPhoto);
  
  if (cameraGoalComplete) {
    return {
      status: "done",
      summary: "Camera goal completed: opened, flipped (if needed), photo taken (if needed)"
    };
  }
  
  // If we've been stuck on the same action too long, try something different
  if (stepNumber > 5 && lastActionType === "launchCamera") {
    return {
      status: "blocked",
      error: "Camera launched but can't find controls for flip/photo",
      suggestedFix: "Check if camera app UI is different than expected"
    };
  }
  
  // For non-camera goals or when stuck
  return {
    status: "blocked",
    error: "Unable to determine next step for this goal",
    suggestedFix: "Try a simpler goal or break this into smaller steps"
  };
}