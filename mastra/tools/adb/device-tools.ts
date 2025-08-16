import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { AdbWrapper } from "./adb-wrapper";
import { ToolResult, DeviceInfo } from "./types";

const adb = new AdbWrapper();

export const deviceGetInfo = createTool({
  id: "device.getInfo",
  description: "Get device information including width, height, density, orientation, and focused component",
  inputSchema: z.object({
    serial: z.string().optional().describe("Device serial (optional)")
  }),
  outputSchema: z.object({
    ok: z.boolean(),
    data: z.object({
      width: z.number(),
      height: z.number(),
      density: z.number(),
      orientation: z.number(),
      focusComponent: z.string().optional()
    }).optional(),
    error: z.string().optional()
  }),
  execute: async ({ context: { serial } }): Promise<ToolResult<DeviceInfo>> => {
    try {
      if (serial) adb.setSerial(serial);

      // Get window size
      const sizeResult = await adb.runAdb(["shell", "wm", "size"]);
      if (!sizeResult.ok) return sizeResult;

      // Get density
      const densityResult = await adb.runAdb(["shell", "wm", "density"]);
      if (!densityResult.ok) return densityResult;

      // Get orientation (0=portrait, 1=landscape, 2=reverse portrait, 3=reverse landscape)
      const orientationResult = await adb.runAdb(["shell", "dumpsys", "input", "|", "grep", "'SurfaceOrientation'"]);

      // Get focused window/component
      const focusResult = await adb.runAdb(["shell", "dumpsys", "window", "windows", "|", "grep", "-E", "'mCurrentFocus|mFocusedApp'"]);

      // Parse size (format: "Physical size: 1080x2340")
      const sizeMatch = sizeResult.data?.match(/(\d+)x(\d+)/);
      const width = sizeMatch ? parseInt(sizeMatch[1]) : 1080;
      const height = sizeMatch ? parseInt(sizeMatch[2]) : 2340;

      // Parse density (format: "Physical density: 420")
      const densityMatch = densityResult.data?.match(/(\d+)/);
      const density = densityMatch ? parseInt(densityMatch[1]) : 420;

      // Parse orientation
      const orientationMatch = orientationResult.data?.match(/SurfaceOrientation:\s*(\d+)/);
      const orientation = orientationMatch ? parseInt(orientationMatch[1]) : 0;

      // Parse focused component
      const focusMatch = focusResult.data?.match(/mCurrentFocus=Window\{[^}]*\s+([^}]+)\}/);
      const focusComponent = focusMatch?.[1];

      return {
        ok: true,
        data: {
          width,
          height,
          density,
          orientation,
          focusComponent
        }
      };
    } catch (error: any) {
      return { ok: false, error: error?.message || "Failed to get device info" };
    }
  }
});

export const deviceWake = createTool({
  id: "device.wake",
  description: "Wake up the device screen",
  inputSchema: z.object({
    serial: z.string().optional().describe("Device serial (optional)")
  }),
  outputSchema: z.object({
    ok: z.boolean(),
    data: z.string().optional(),
    error: z.string().optional()
  }),
  execute: async ({ context: { serial } }): Promise<ToolResult<string>> => {
    if (serial) adb.setSerial(serial);
    return await adb.runAdb(["shell", "input", "keyevent", "KEYCODE_WAKEUP"]);
  }
});

export const deviceSleep = createTool({
  id: "device.sleep",
  description: "Put the device to sleep",
  inputSchema: z.object({
    serial: z.string().optional().describe("Device serial (optional)")
  }),
  outputSchema: z.object({
    ok: z.boolean(),
    data: z.string().optional(),
    error: z.string().optional()
  }),
  execute: async ({ context: { serial } }): Promise<ToolResult<string>> => {
    if (serial) adb.setSerial(serial);
    return await adb.runAdb(["shell", "input", "keyevent", "KEYCODE_POWER"]);
  }
});

export const deviceUnlockWithSwipe = createTool({
  id: "device.unlockWithSwipe",
  description: "Unlock device with upward swipe gesture",
  inputSchema: z.object({
    serial: z.string().optional().describe("Device serial (optional)")
  }),
  outputSchema: z.object({
    ok: z.boolean(),
    data: z.string().optional(),
    error: z.string().optional()
  }),
  execute: async ({ context: { serial } }): Promise<ToolResult<string>> => {
    if (serial) adb.setSerial(serial);
    
    // Get device info first to calculate swipe coordinates
    const infoResult = await deviceGetInfo.execute({ context: { serial } });
    if (!infoResult.ok || !infoResult.data) {
      return { ok: false, error: "Failed to get device info for swipe calculation" };
    }

    const { width, height } = infoResult.data;
    const startY = Math.floor(height * 0.8);
    const endY = Math.floor(height * 0.2);
    const centerX = Math.floor(width * 0.5);

    return await adb.runAdb([
      "shell", "input", "swipe", 
      centerX.toString(), startY.toString(), 
      centerX.toString(), endY.toString(), 
      "500"
    ]);
  }
});

export const deviceKeyevent = createTool({
  id: "device.keyevent",
  description: "Send a key event to the device",
  inputSchema: z.object({
    codeOrName: z.string().describe("Key code number or name (e.g., '4' or 'KEYCODE_BACK')"),
    serial: z.string().optional().describe("Device serial (optional)")
  }),
  outputSchema: z.object({
    ok: z.boolean(),
    data: z.string().optional(),
    error: z.string().optional()
  }),
  execute: async ({ context: { codeOrName, serial } }): Promise<ToolResult<string>> => {
    if (serial) adb.setSerial(serial);
    return await adb.runAdb(["shell", "input", "keyevent", codeOrName]);
  }
});