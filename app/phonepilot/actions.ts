"use server";

import { mastra } from "../../mastra";
import { executeGoalWithPhonePilot, executeSingleAction } from "../../mastra/agents/phonepilot-agent";
import { runAllDemos } from "../../mastra/demos";

export async function executeGoal(formData: FormData) {
  const goal = formData.get("goal")?.toString();
  const maxStepsInput = formData.get("maxSteps")?.toString();
  const deviceSerial = formData.get("deviceSerial")?.toString();

  if (!goal) {
    return { success: false, error: "Goal is required" };
  }

  try {
    // Only use explicit maxSteps if it's different from the default 20
    // This allows smart detection to work
    let maxSteps: number | undefined;
    if (maxStepsInput && maxStepsInput !== "20") {
      maxSteps = parseInt(maxStepsInput);
    }
    // If it's 20 or not specified, let smart detection handle it
    
    const result = await executeGoalWithPhonePilot(goal, maxSteps, deviceSerial);
    return result;
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function executeSingleAdbAction(formData: FormData) {
  const action = formData.get("action")?.toString();
  const params = formData.get("params")?.toString();
  const deviceSerial = formData.get("deviceSerial")?.toString();

  if (!action) {
    return { success: false, error: "Action is required" };
  }

  try {
    const parsedParams = params ? JSON.parse(params) : {};
    const result = await executeSingleAction(action, parsedParams, deviceSerial);
    return result;
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function runDemoSuite(formData: FormData) {
  const pin = formData.get("pin")?.toString();
  const channelName = formData.get("channelName")?.toString() || "general";
  const slackPackage = formData.get("slackPackage")?.toString() || "com.Slack";
  const deviceSerial = formData.get("deviceSerial")?.toString();
  const profileCount = parseInt(formData.get("profileCount")?.toString() || "3");

  try {
    const result = await runAllDemos({
      pin,
      channelName,
      slackPackage,
      deviceSerial,
      profileCount
    });
    return result;
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function getDeviceInfo(formData: FormData) {
  const deviceSerial = formData.get("deviceSerial")?.toString();

  try {
    const result = await executeSingleAction("deviceGetInfo", {}, deviceSerial);
    return result;
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function takeScreenshot(formData: FormData) {
  const deviceSerial = formData.get("deviceSerial")?.toString();
  const path = formData.get("path")?.toString() || "/sdcard/phonepilot_ui.png";

  try {
    const result = await executeSingleAction("mediaScreenshot", { path }, deviceSerial);
    return result;
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}