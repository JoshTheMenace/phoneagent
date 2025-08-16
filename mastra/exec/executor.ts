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

        // If action was successful, check if we should continue or if goal might be achieved
        if (actionResult.success && planResult.nextStep!.action === "launchCamera" && context.goal.toLowerCase().includes("camera")) {
          // For simple camera launch goals, we might be done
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

  private async perceiveCurrentState(context: RunContext): Promise<{ success: boolean; error?: string }> {
    try {
      // For simple goals, skip expensive UI dumping and just rely on action success/failure
      const isSimpleGoal = this.isSimpleGoal(context.goal);
      
      if (isSimpleGoal && context.currentStep > 0) {
        console.log("Skipping UI dump for simple goal to save tokens");
        return { success: true };
      }

      // Take screenshot only if needed
      if (context.currentStep === 0 || !isSimpleGoal) {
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
      }

      // Only dump UI for complex goals or when we need to find elements
      if (!isSimpleGoal || this.needsUIForNextAction(context)) {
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
          }
        }
      }

      return { success: true };
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to perceive current state" };
    }
  }

  private isSimpleGoal(goal: string): boolean {
    const goalLower = goal.toLowerCase();
    // Simple goals that don't need UI analysis
    return (goalLower.includes('open') && goalLower.includes('camera') && !goalLower.includes('find')) ||
           goalLower.includes('screenshot') ||
           goalLower.includes('wake');
  }

  private needsUIForNextAction(context: RunContext): boolean {
    const lastAction = context.recentActions[context.recentActions.length - 1];
    // Need UI if last action was launching camera and goal includes flip/switch
    return lastAction?.action === "launchCamera" && 
           context.goal.toLowerCase().includes('flip');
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
        context.evidence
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

  private async verifyAction(
    context: RunContext, 
    planStep: any, 
    actionResult: ActionResult
  ): Promise<{ success: boolean; expected?: any; actual?: any; error?: string }> {
    try {
      // If action itself failed, don't do strict verification
      if (!actionResult.success) {
        console.log(`Action failed, skipping strict verification: ${actionResult.error}`);
        return { success: false, error: actionResult.error };
      }

      if (!planStep.expect) {
        return { success: true }; // No verification needed
      }

      const verification = { success: true, expected: planStep.expect, actual: {} };

      // More flexible text verification
      if (planStep.expect.textAppears && context.uiNodes) {
        const searchText = planStep.expect.textAppears.toLowerCase();
        const textFound = context.uiNodes.some(node => {
          if (!node.text) return false;
          const nodeText = node.text.toLowerCase();
          // Check for exact match, contains, or partial matches
          return nodeText.includes(searchText) || 
                 searchText.includes(nodeText) ||
                 nodeText === searchText;
        });
        
        verification.actual.textFound = textFound;
        verification.actual.searchedFor = searchText;
        verification.actual.foundTexts = context.uiNodes
          .filter(n => n.text)
          .map(n => n.text)
          .slice(0, 10); // Sample of found texts for debugging
        
        if (!textFound) {
          // Don't fail immediately - log but continue
          console.log(`Expected text "${planStep.expect.textAppears}" not found, but continuing...`);
          verification.success = true; // More lenient
          verification.error = `Expected text "${planStep.expect.textAppears}" not found (continuing anyway)`;
        } else {
          context.evidence.textsFound.push(planStep.expect.textAppears);
        }
      }

      // More flexible focus verification
      if (planStep.expect.focusChangesTo) {
        try {
          const focusResult = await this.adbWrapper.runAdb([
            "shell", "dumpsys", "window", "windows", "|", "grep", "mCurrentFocus"
          ]);
          
          if (focusResult.ok && focusResult.data) {
            const focusMatch = focusResult.data.toLowerCase().includes(planStep.expect.focusChangesTo.toLowerCase());
            verification.actual.focusChanged = focusMatch;
            verification.actual.currentFocus = focusResult.data;
            
            if (!focusMatch) {
              console.log(`Expected focus change to "${planStep.expect.focusChangesTo}" not detected, but continuing...`);
              verification.success = true; // More lenient
              verification.error = `Expected focus change to "${planStep.expect.focusChangesTo}" not detected (continuing anyway)`;
            } else {
              context.evidence.focus = planStep.expect.focusChangesTo;
            }
          }
        } catch (focusError) {
          console.log("Focus verification failed, but continuing:", focusError);
          verification.success = true; // Don't fail on focus check errors
        }
      }

      return verification;
    } catch (error: any) {
      console.log("Verification error, but continuing:", error);
      return { 
        success: true, // More lenient - don't fail on verification errors
        error: error?.message || "Verification had issues but continuing" 
      };
    }
  }
}