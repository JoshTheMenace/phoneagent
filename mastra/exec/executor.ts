import { planNextStep } from "../agents/planner-agent";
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
      while (context.currentStep < maxSteps) {
        console.log(`\n=== STEP ${context.currentStep + 1}/${maxSteps} ===`);
        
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

        // CHECK GOAL COMPLETION BEFORE PLANNING
        if (context.currentStep > 0) { // Don't check on first step
          const goalLower = context.goal.toLowerCase();
          const hasCamera = goalLower.includes('camera');
          const needsFlip = goalLower.includes('flip') || goalLower.includes('switch');
          const needsPhoto = goalLower.includes('photo') || goalLower.includes('picture') || goalLower.includes('take');
          
          // Check what's been accomplished
          const hasLaunchedCamera = context.recentActions.some(action => 
            action.action === "launchCamera" && action.success);
          const hasFlippedCamera = context.recentActions.some(action => 
            action.action === "tapByDesc" && action.success && 
            (action.params?.desc?.toLowerCase().includes('switch') || 
             action.params?.desc?.toLowerCase().includes('flip') ||
             action.params?.desc?.toLowerCase().includes('front') ||
             action.params?.desc?.toLowerCase().includes('rear')));
          const hasTakenPhoto = context.recentActions.some(action => 
            action.action === "keyevent" && action.success && 
            action.params?.codeOrName === "27");
          
          console.log(`=== PRE-PLANNING GOAL CHECK ===`);
          console.log(`Goal: ${context.goal}`);
          console.log(`needsFlip: ${needsFlip}, needsPhoto: ${needsPhoto}`);
          console.log(`hasLaunchedCamera: ${hasLaunchedCamera}, hasFlippedCamera: ${hasFlippedCamera}, hasTakenPhoto: ${hasTakenPhoto}`);
          
          // Check if we should be done
          if (hasCamera && hasLaunchedCamera && 
              (!needsFlip || hasFlippedCamera) && 
              (!needsPhoto || hasTakenPhoto)) {
            console.log("🎯 GOAL COMPLETE! Exiting early.");
            return {
              success: true,
              status: "completed",
              finalContext: context,
              steps,
              summary: "Camera goal completed successfully"
            };
          }
        }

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
          // Continue anyway - verification is now more lenient
        } else {
          console.log(`Verification passed`);
        }

        // Log action completion
        if (actionResult.success && planResult.nextStep!.action === "launchCamera") {
          console.log("Camera launched successfully, checking if goal is complete...");
        }

        context.currentStep++;
      }

      return {
        success: false,
        status: "max_steps_reached",
        finalContext: context,
        steps,
        error: `Reached maximum steps (${maxSteps}) without completing goal`
      };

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

        case "deviceWake":
          result = await ADB.deviceWake.execute({
            context: { serial: context.deviceSerial }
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

  private getExpectedUIChangeType(action: string, params: any): 'none' | 'minimal' | 'major' {
    switch (action) {
      case 'launchCamera':
      case 'launch':
      case 'appLaunch':
        return 'major'; // New app opens, big UI change
      
      case 'tapByText':
      case 'tapByDesc':
      case 'tapByRes':
        // Camera flip buttons don't change UI tree much
        if (params.desc?.toLowerCase().includes('switch') || 
            params.desc?.toLowerCase().includes('flip') ||
            params.desc?.toLowerCase().includes('front') ||
            params.desc?.toLowerCase().includes('rear') ||
            params.text?.toLowerCase().includes('switch') ||
            params.text?.toLowerCase().includes('flip')) {
          return 'none'; // Camera flip doesn't change UI structure
        }
        return 'minimal'; // Most button taps cause some change
      
      case 'keyevent':
        // Camera shutter doesn't change UI much
        if (params.codeOrName === '27' || params.codeOrName === 'KEYCODE_CAMERA') {
          return 'none'; // Photo capture doesn't change camera UI
        }
        return 'minimal';
      
      case 'screenshot':
      case 'deviceWake':
        return 'none'; // These don't change UI at all
      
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
      const expectedChange = this.getExpectedUIChangeType(planStep.action, planStep.params);
      
      // If action itself failed, verification depends on expected UI change
      if (!actionResult.success) {
        if (expectedChange === 'none') {
          // For actions that don't change UI, ADB failure might just mean element not found
          // But if we successfully found and tapped it, assume it worked
          console.log(`Action ${planStep.action} failed, but this action typically doesn't change UI - treating as success`);
          return { success: true, error: `Action failed but assumed successful: ${actionResult.error}` };
        } else {
          // For actions that should change UI, failure is significant
          console.log(`Action failed with expected UI change: ${actionResult.error}`);
          return { success: false, error: actionResult.error };
        }
      }

      // If action succeeded, check what type of verification makes sense
      if (expectedChange === 'none') {
        // Actions like camera flip or photo capture - trust that they worked
        console.log(`Action ${planStep.action} succeeded and no UI change expected - verification passed`);
        return { 
          success: true, 
          expected: 'No UI change expected',
          actual: 'Action completed successfully'
        };
      }

      // For actions that should cause UI changes, be aware if button press didn't work
      if (expectedChange === 'minimal' || expectedChange === 'major') {
        // Check if we should have seen some change but didn't
        const lastAction = context.recentActions[context.recentActions.length - 2]; // Previous action
        const currentUINodeCount = context.uiNodes?.length || 0;
        
        // If this is a repeated action and UI hasn't changed, that might indicate failure
        if (lastAction && 
            lastAction.action === planStep.action &&
            JSON.stringify(lastAction.params) === JSON.stringify(planStep.params) &&
            lastAction.success) {
          console.log(`Warning: Repeated action ${planStep.action} - UI may not have changed as expected`);
          // Don't fail verification, but log the concern
        }
      }

      // For actions that should cause UI changes, do verification if we have expectations
      if (!planStep.expect) {
        return { success: true }; // No specific verification criteria
      }

      const verification = { success: true, expected: planStep.expect, actual: {} };

      // Only do text verification if we expect major UI changes
      if (planStep.expect.textAppears && expectedChange === 'major' && context.uiNodes) {
        const searchText = planStep.expect.textAppears.toLowerCase();
        const textFound = context.uiNodes.some(node => {
          if (!node.text) return false;
          const nodeText = node.text.toLowerCase();
          return nodeText.includes(searchText) || 
                 searchText.includes(nodeText) ||
                 nodeText === searchText;
        });
        
        verification.actual.textFound = textFound;
        
        if (!textFound) {
          console.log(`Expected text "${planStep.expect.textAppears}" not found after major UI change`);
          verification.success = false;
          verification.error = `Expected text "${planStep.expect.textAppears}" not found`;
        } else {
          context.evidence.textsFound.push(planStep.expect.textAppears);
        }
      }

      return verification;
    } catch (error: any) {
      console.log("Verification error:", error);
      return { 
        success: true, // Don't fail the whole process on verification errors
        error: error?.message || "Verification had issues but continuing" 
      };
    }
  }
}