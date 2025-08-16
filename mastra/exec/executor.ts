import { planNextStep, plannerAgent } from "../agents/planner-agent";
import { analyzeScreen } from "../agents/analyzer-agent";
import * as ADB from "../tools/adb";
import { ToolResult, UiNode, DeviceInfo } from "../tools/adb/types";

export interface RunContext {
  goal: string;
  currentStep: number;
  maxSteps: number;
  deviceSerial?: string;
  deviceInfo?: DeviceInfo;
  lastScreenshot?: {
    path: string;
    base64?: string;
    width: number;
    height: number;
  };
  uiNodes?: UiNode[];
  recentActions: ActionResult[];
  evidence: {
    screenshots: string[];
    textsFound: string[];
    focus?: string;
  };
}

export interface ActionResult {
  step: number;
  action: string;
  params: any;
  success: boolean;
  result?: any;
  error?: string;
  timestamp: number;
  verification?: {
    expected?: any;
    actual?: any;
    success: boolean;
    error?: string;
  };
}

export interface ExecutionResult {
  success: boolean;
  status: "completed" | "failed" | "max_steps_reached";
  finalContext: RunContext;
  steps: ActionResult[];
  summary?: string;
  error?: string;
}

export class PhonePilotExecutor {
  private adbWrapper: ADB.AdbWrapper;

  constructor(deviceSerial?: string) {
    this.adbWrapper = new ADB.AdbWrapper(deviceSerial);
  }

  async executeGoal(
    goal: string,
    maxSteps: number = 20,
    deviceSerial?: string
  ): Promise<ExecutionResult> {
    const context: RunContext = {
      goal,
      currentStep: 0,
      maxSteps,
      deviceSerial,
      recentActions: [],
      evidence: {
        screenshots: [],
        textsFound: []
      }
    };

    const steps: ActionResult[] = [];

    try {
      // Initialize device connection and get info
      await this.initializeDevice(context);

      // Main PAOV loop
      let attemptCount = 0;
      const maxAttempts = maxSteps * 3; // Allow retries
      
      while (context.currentStep < maxSteps && attemptCount < maxAttempts) {
        attemptCount++;
        console.log(`\n=== STEP ${context.currentStep + 1}/${maxSteps} (Attempt ${attemptCount}) ===`);
        
        // PERCEIVE: Get current UI state
        const perceptionResult = await this.perceiveCurrentState(context);
        if (!perceptionResult.success) {
          return {
            success: false,
            status: "failed",
            finalContext: context,
            steps,
            error: perceptionResult.error
          };
        }

        // LET AI PLANNER DECIDE COMPLETION - no hardcoded goal logic

        // PLAN: Determine next action
        const planResult = await this.planNextAction(context);
        if (!planResult) {
          return {
            success: false,
            status: "failed", 
            finalContext: context,
            steps,
            error: "Failed to generate plan"
          };
        }

        // Check if goal is complete
        if (planResult.status === "done") {
          return {
            success: true,
            status: "completed",
            finalContext: context,
            steps,
            summary: planResult.summary
          };
        }

        // Check if blocked
        if (planResult.status === "blocked") {
          return {
            success: false,
            status: "failed",
            finalContext: context,
            steps,
            error: `Blocked: ${planResult.error}. Suggested fix: ${planResult.suggestedFix}`
          };
        }

        // ACT: Execute the planned action
        const actionResult = await this.executeAction(context, planResult.nextStep!);
        steps.push(actionResult);
        context.recentActions.push(actionResult);

        // OBSERVE: Take screenshot and dump UI after action
        await this.observeAfterAction(context);

        // VERIFY: Check if expected outcomes occurred
        const verifyResult = await this.verifyAction(context, planResult.nextStep!, actionResult);
        actionResult.verification = verifyResult;

        // Log verification results
        if (!verifyResult.success) {
          console.log(`Verification failed: ${verifyResult.error}`);
          // Don't increment step - will retry
        } else {
          console.log(`Verification passed`);
          
          // Only increment step on successful actions
          if (actionResult.success) {
            console.log(`✅ Action successful - advancing to next step`);
            context.currentStep++;
            
            // Check if AI thinks goal is complete after this successful action
            console.log(`🤔 Checking if goal might be complete after successful action...`);
            const completionCheckResult = await this.checkGoalCompletion(context, planResult.nextStep!);
            
            if (completionCheckResult.isComplete) {
              console.log(`🎯 GOAL COMPLETE! AI determined goal is finished.`);
              return {
                success: true,
                status: "completed",
                finalContext: context,
                steps,
                summary: completionCheckResult.summary || "Goal completed successfully"
              };
            }
          } else {
            console.log(`❌ Action failed - staying on current step to retry`);
          }
        }
      }

      // Check why we exited the loop
      if (attemptCount >= maxAttempts) {
        return {
          success: false,
          status: "max_attempts_reached",
          finalContext: context,
          steps,
          error: `Reached maximum attempts (${maxAttempts}) without completing goal`
        };
      } else {
        return {
          success: false,
          status: "max_steps_reached",
          finalContext: context,
          steps,
          error: `Reached maximum steps (${maxSteps}) without completing goal`
        };
      }

    } catch (error: any) {
      return {
        success: false,
        status: "failed",
        finalContext: context,
        steps,
        error: error?.message || "Unknown execution error"
      };
    }
  }

  private async initializeDevice(context: RunContext): Promise<{ success: boolean; error?: string }> {
    try {
      // Get device serial if not provided
      if (!context.deviceSerial) {
        const serialResult = await this.adbWrapper.getFirstDeviceSerial();
        if (!serialResult.ok) {
          return { success: false, error: serialResult.error };
        }
        context.deviceSerial = serialResult.data;
        this.adbWrapper.setSerial(serialResult.data!);
      }

      // Get device info
      const deviceInfoResult = await ADB.deviceGetInfo.execute({ 
        context: { serial: context.deviceSerial } 
      });
      if (deviceInfoResult.ok && deviceInfoResult.data) {
        context.deviceInfo = deviceInfoResult.data;
      }

      return { success: true };
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to initialize device" };
    }
  }

  private shouldTakeScreenshot(context: RunContext): boolean {
    // Take screenshot only for:
    // 1. First step (baseline)
    // 2. After major UI changes (app launches)
    // 3. When explicitly debugging issues
    
    if (context.currentStep === 0) return true; // Always take initial screenshot
    
    const lastAction = context.recentActions[context.recentActions.length - 1];
    if (!lastAction) return false;
    
    // Take screenshot after major UI changes
    const expectedChange = this.getExpectedUIChangeType(lastAction.action, lastAction.params);
    if (expectedChange === 'major') return true;
    
    // Take screenshot if last few actions failed (debugging)
    const recentFailures = context.recentActions.slice(-3).filter(a => !a.success).length;
    if (recentFailures >= 2) return true;
    
    return false;
  }

  private async perceiveCurrentState(context: RunContext): Promise<{ success: boolean; error?: string }> {
    try {
      // Strategic screenshot taking
      if (this.shouldTakeScreenshot(context)) {
        console.log("Taking strategic screenshot");
        const screenshotResult = await ADB.mediaScreenshot.execute({
          context: { 
            path: `/sdcard/phonepilot_step_${context.currentStep}.png`,
            serial: context.deviceSerial 
          }
        });

        if (screenshotResult.ok && screenshotResult.data) {
          context.lastScreenshot = screenshotResult.data;
          context.evidence.screenshots.push(screenshotResult.data.path);
        }
      } else {
        console.log("Skipping screenshot - not needed for this step");
      }

      // Smart UI dumping - only when we need to find elements
      if (this.needsUIForNextAction(context)) {
        console.log("Taking UI dump - needed to find elements");
        const uiDumpResult = await ADB.uiDump.execute({
          context: { serial: context.deviceSerial }
        });

        if (uiDumpResult.ok && uiDumpResult.data) {
          // Parse UI nodes
          const parseResult = await ADB.uiParse.execute({
            context: { xml: uiDumpResult.data.xml }
          });

          if (parseResult.ok && parseResult.data) {
            context.uiNodes = parseResult.data;
            console.log(`Parsed ${parseResult.data.length} UI nodes`);
          }
        }
      } else {
        console.log("Skipping UI dump - not needed for next action");
        // Clear old UI nodes if we're not updating them
        context.uiNodes = [];
      }

      return { success: true };
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to perceive current state" };
    }
  }

  private isSimpleGoal(goal: string): boolean {
    const goalLower = goal.toLowerCase();
    // Only truly simple goals that never need UI interaction
    return goalLower === 'screenshot' || 
           goalLower === 'wake' ||
           goalLower === 'wake device' ||
           (goalLower.includes('open') && goalLower.includes('camera') && 
            !goalLower.includes('flip') && !goalLower.includes('switch') && 
            !goalLower.includes('take') && !goalLower.includes('photo'));
  }

  private needsUIForNextAction(context: RunContext): boolean {
    const goalLower = context.goal.toLowerCase();
    const lastAction = context.recentActions[context.recentActions.length - 1];
    
    // Always need UI if goal involves finding/interacting with elements
    if (goalLower.includes('flip') || goalLower.includes('switch') || 
        goalLower.includes('take') || goalLower.includes('photo') ||
        goalLower.includes('share') || goalLower.includes('send')) {
      return true;
    }
    
    // Need UI if last action failed (to understand why)
    if (lastAction && !lastAction.success) {
      return true;
    }
    
    return false;
  }

  private async planNextAction(context: RunContext) {
    try {
      const currentState = {
        uiNodes: context.uiNodes,
        screenshot: context.lastScreenshot,
        step: context.currentStep
      };

      const lastAction = context.recentActions.length > 0 
        ? context.recentActions[context.recentActions.length - 1]
        : undefined;

      return await planNextStep(
        context.goal,
        currentState,
        lastAction,
        context.deviceInfo,
        context.evidence,
        context.recentActions
      );
    } catch (error: any) {
      console.error("Planning error:", error);
      return null;
    }
  }

  private async executeAction(context: RunContext, planStep: any): Promise<ActionResult> {
    const actionResult: ActionResult = {
      step: context.currentStep,
      action: planStep.action,
      params: planStep.params,
      success: false,
      timestamp: Date.now()
    };

    try {
      let result: ToolResult<any>;

      // Execute action based on type
      switch (planStep.action) {
        case "tap":
          result = await ADB.inputTap.execute({
            context: { ...planStep.params, serial: context.deviceSerial }
          });
          break;

        case "tapByText":
          // Find element by text and tap it
          if (context.uiNodes) {
            const findResult = await ADB.uiFindByText.execute({
              context: { 
                text: planStep.params.text,
                contains: planStep.params.contains || false,
                nodes: context.uiNodes
              }
            });
            
            if (findResult.ok && findResult.data) {
              result = await ADB.uiTapNode.execute({
                context: { node: findResult.data, serial: context.deviceSerial }
              });
            } else {
              result = { ok: false, error: "Element not found by text" };
            }
          } else {
            result = { ok: false, error: "No UI nodes available" };
          }
          break;

        case "tapByDesc":
          // Find element by description and tap it
          if (context.uiNodes) {
            const findResult = await ADB.uiFindByDesc.execute({
              context: { 
                desc: planStep.params.desc,
                contains: planStep.params.contains || false,
                nodes: context.uiNodes
              }
            });
            
            if (findResult.ok && findResult.data) {
              result = await ADB.uiTapNode.execute({
                context: { node: findResult.data, serial: context.deviceSerial }
              });
            } else {
              result = { ok: false, error: "Element not found by description" };
            }
          } else {
            result = { ok: false, error: "No UI nodes available" };
          }
          break;

        case "tapByRes":
          // Find element by resource ID and tap it
          if (context.uiNodes) {
            const findResult = await ADB.uiFindByRes.execute({
              context: { 
                res: planStep.params.res,
                contains: planStep.params.contains || false,
                nodes: context.uiNodes
              }
            });
            
            if (findResult.ok && findResult.data) {
              result = await ADB.uiTapNode.execute({
                context: { node: findResult.data, serial: context.deviceSerial }
              });
            } else {
              result = { ok: false, error: "Element not found by resource ID" };
            }
          } else {
            result = { ok: false, error: "No UI nodes available" };
          }
          break;

        case "typeText":
          result = await ADB.inputTypeText.execute({
            context: { ...planStep.params, serial: context.deviceSerial }
          });
          break;

        case "launch":
          result = await ADB.appLaunch.execute({
            context: { ...planStep.params, serial: context.deviceSerial }
          });
          break;

        case "launchCamera":
          // Use the reliable camera intent launch
          result = await ADB.appLaunch.execute({
            context: { 
              action: "android.media.action.STILL_IMAGE_CAMERA",
              serial: context.deviceSerial 
            }
          });
          break;

        case "monkeyLaunch":
          result = await ADB.appMonkeyLaunch.execute({
            context: { ...planStep.params, serial: context.deviceSerial }
          });
          break;

        case "swipe":
          result = await ADB.inputSwipe.execute({
            context: { ...planStep.params, serial: context.deviceSerial }
          });
          break;

        case "keyevent":
          result = await ADB.deviceKeyevent.execute({
            context: { ...planStep.params, serial: context.deviceSerial }
          });
          break;

        case "waitForText":
          result = await ADB.uiWaitForText.execute({
            context: { ...planStep.params, serial: context.deviceSerial }
          });
          break;

        case "screenshot":
          result = await ADB.mediaScreenshot.execute({
            context: { ...planStep.params, serial: context.deviceSerial }
          });
          break;

        case "shareImage":
          result = await ADB.shareSendImage.execute({
            context: { ...planStep.params, serial: context.deviceSerial }
          });
          break;

        case "getLatestImage":
          result = await ADB.mediaLatestImageUri.execute({
            context: { serial: context.deviceSerial }
          });
          break;

        case "listApps":
          result = await ADB.appListInstalled.execute({
            context: { ...planStep.params, serial: context.deviceSerial }
          });
          break;

        case "deviceWake":
          result = await ADB.deviceWake.execute({
            context: { serial: context.deviceSerial }
          });
          break;

        case "findByText":
          result = await ADB.uiFindByText.execute({
            context: { ...planStep.params, nodes: context.uiNodes }
          });
          break;

        case "findByDesc":
          result = await ADB.uiFindByDesc.execute({
            context: { ...planStep.params, nodes: context.uiNodes }
          });
          break;

        case "findByRes":
          result = await ADB.uiFindByRes.execute({
            context: { ...planStep.params, nodes: context.uiNodes }
          });
          break;

        default:
          result = { ok: false, error: `Unknown action: ${planStep.action}` };
      }

      actionResult.success = result.ok;
      actionResult.result = result.data;
      actionResult.error = result.error;

      console.log(`\n--- Action ${planStep.action} ---`);
      console.log(`Params:`, JSON.stringify(planStep.params, null, 2));
      console.log(`Result: ${result.ok ? 'SUCCESS' : 'FAILED'}`);
      if (result.data) {
        console.log(`Data:`, result.data);
      }
      if (!result.ok) {
        console.log(`Error: ${result.error}`);
      }
      console.log(`--- End Action ---\n`);

      return actionResult;
    } catch (error: any) {
      actionResult.error = error?.message || "Action execution failed";
      console.log(`Action ${planStep.action}: FAILED - ${actionResult.error}`);
      return actionResult;
    }
  }

  private async observeAfterAction(context: RunContext): Promise<void> {
    // Wait a moment for UI to settle
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // Re-perceive state after action
    await this.perceiveCurrentState(context);
  }

  private async checkGoalCompletion(context: RunContext, lastAction: any): Promise<{ isComplete: boolean; summary?: string }> {
    try {
      // Ask the AI planner to evaluate if the goal is complete based on recent actions
      const completionPrompt = `
GOAL: ${context.goal}

RECENT ACTIONS COMPLETED:
${context.recentActions.map((action, i) => 
  `${i + 1}. ${action.action} ${action.success ? '✅' : '❌'} - ${JSON.stringify(action.params)}`
).join('\n')}

LATEST ACTION: ${lastAction.action} ✅ - ${JSON.stringify(lastAction.params)}

Based on the goal and the successful actions that have been completed, is the goal now complete?

Respond with ONLY a JSON object:
{
  "isComplete": true/false,
  "summary": "brief explanation of whether goal is done"
}
`;

      const response = await plannerAgent.generate(completionPrompt);
      
      // Try to parse JSON response
      const jsonPatterns = [
        /\{[^}]*"isComplete"[^}]*\}/,
        /\{[\s\S]*?\}/
      ];
      
      for (const pattern of jsonPatterns) {
        const match = response.text.match(pattern);
        if (match) {
          try {
            const parsed = JSON.parse(match[0]);
            if (parsed.hasOwnProperty('isComplete')) {
              return {
                isComplete: parsed.isComplete,
                summary: parsed.summary || 'AI completion check'
              };
            }
          } catch (e) {
            continue;
          }
        }
      }
      
      // If parsing failed, use heuristic
      return this.heuristicGoalCompletion(context);
      
    } catch (error) {
      console.log("Goal completion check error:", error);
      return this.heuristicGoalCompletion(context);
    }
  }

  private heuristicGoalCompletion(context: RunContext): { isComplete: boolean; summary?: string } {
    // Simple heuristic: if we've had 3+ successful actions for a multi-step goal, likely complete
    const successfulActions = context.recentActions.filter(a => a.success).length;
    const isMultiStepGoal = context.goal.toLowerCase().includes(' and ') || 
                           context.goal.toLowerCase().includes(',') ||
                           context.goal.toLowerCase().split(' ').length > 4;
    
    if (isMultiStepGoal && successfulActions >= 3) {
      return {
        isComplete: true,
        summary: `Likely complete after ${successfulActions} successful actions for multi-step goal`
      };
    }
    
    if (!isMultiStepGoal && successfulActions >= 1) {
      return {
        isComplete: true,
        summary: `Simple goal likely complete after ${successfulActions} successful action(s)`
      };
    }
    
    return { isComplete: false };
  }

  private getExpectedUIChangeType(action: string, params: any): 'none' | 'minimal' | 'major' {
    switch (action) {
      case 'launchCamera':
      case 'launch':
      case 'appLaunch':
        return 'major'; // New app opens, big UI change
      
      case 'screenshot':
      case 'deviceWake':
        return 'none'; // These don't change UI at all
      
      case 'keyevent':
        return 'minimal'; // Key events might cause changes
      
      case 'tapByText':
      case 'tapByDesc':
      case 'tapByRes':
      case 'tap':
        return 'minimal'; // Most UI interactions cause some change
      
      default:
        return 'minimal';
    }
  }

  private async verifyAction(
    context: RunContext, 
    planStep: any, 
    actionResult: ActionResult
  ): Promise<{ success: boolean; expected?: any; actual?: any; error?: string }> {
    try {
      // SIMPLIFIED VERIFICATION: Trust successful actions, learn from patterns
      
      // If action succeeded according to ADB, trust it
      if (actionResult.success) {
        console.log(`Action ${planStep.action} succeeded - trusting result`);
        return { 
          success: true, 
          expected: 'Action executed successfully',
          actual: 'Trusted successful ADB result'
        };
      }
      
      // If action failed, only fail verification for critical actions
      const criticalActions = ['launchCamera', 'launch', 'deviceWake'];
      if (criticalActions.includes(planStep.action)) {
        console.log(`Critical action ${planStep.action} failed: ${actionResult.error}`);
        return { success: false, error: actionResult.error };
      }
      
      // For non-critical actions that failed, warn but continue
      console.log(`Non-critical action ${planStep.action} failed, but continuing: ${actionResult.error}`);
      return { 
        success: true, 
        error: `Action failed but continuing: ${actionResult.error}` 
      };
      
    } catch (error: any) {
      console.log("Verification error:", error);
      return { 
        success: true, // Don't fail the whole process on verification errors
        error: error?.message || "Verification had issues but continuing" 
      };
    }
  }
}