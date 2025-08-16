import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { AdbWrapper } from "./adb-wrapper";
import { ToolResult, ScreenshotResult } from "./types";

const adb = new AdbWrapper();

export const mediaScreenshot = createTool({
  id: "media.screenshot",
  description: "Take a screenshot and save to device storage",
  inputSchema: z.object({
    path: z.string().optional().default("/sdcard/screenshot.png").describe("Device path to save screenshot"),
    serial: z.string().optional().describe("Device serial (optional)")
  }),
  outputSchema: z.object({
    ok: z.boolean(),
    data: z.object({
      path: z.string(),
      width: z.number(),
      height: z.number()
    }).optional(),
    error: z.string().optional()
  }),
  execute: async ({ context: { path = "/sdcard/screenshot.png", serial } }): Promise<ToolResult<ScreenshotResult>> => {
    try {
      if (serial) adb.setSerial(serial);

      // Take screenshot
      const screenshotResult = await adb.runAdb(["shell", "screencap", "-p", path]);
      if (!screenshotResult.ok) return screenshotResult;

      // Get device info for dimensions
      const { deviceGetInfo } = await import("./device-tools");
      const infoResult = await deviceGetInfo.execute({ context: { serial } });
      
      let width = 1080, height = 2340; // defaults
      if (infoResult.ok && infoResult.data) {
        width = infoResult.data.width;
        height = infoResult.data.height;
      }

      return {
        ok: true,
        data: {
          path,
          width,
          height
        }
      };
    } catch (error: any) {
      return { ok: false, error: error?.message || "Failed to take screenshot" };
    }
  }
});

export const mediaRecordScreen = createTool({
  id: "media.recordScreen",
  description: "Record screen for specified duration",
  inputSchema: z.object({
    durationSec: z.number().describe("Recording duration in seconds"),
    path: z.string().optional().default("/sdcard/screenrecord.mp4").describe("Device path to save recording"),
    serial: z.string().optional().describe("Device serial (optional)")
  }),
  outputSchema: z.object({
    ok: z.boolean(),
    data: z.object({
      path: z.string()
    }).optional(),
    error: z.string().optional()
  }),
  execute: async ({ context: { durationSec, path = "/sdcard/screenrecord.mp4", serial } }): Promise<ToolResult<{ path: string }>> => {
    try {
      if (serial) adb.setSerial(serial);

      // Record screen for specified duration
      const recordResult = await adb.runAdb([
        "shell", "screenrecord", 
        "--time-limit", durationSec.toString(),
        path
      ], { timeoutMs: (durationSec + 5) * 1000 });

      if (!recordResult.ok) return recordResult;

      return {
        ok: true,
        data: { path }
      };
    } catch (error: any) {
      return { ok: false, error: error?.message || "Failed to record screen" };
    }
  }
});

export const mediaLatestImageUri = createTool({
  id: "media.latestImageUri",
  description: "Get the URI of the most recently captured image from MediaStore",
  inputSchema: z.object({
    serial: z.string().optional().describe("Device serial (optional)")
  }),
  outputSchema: z.object({
    ok: z.boolean(),
    data: z.string().optional(),
    error: z.string().optional()
  }),
  execute: async ({ context: { serial } }): Promise<ToolResult<string>> => {
    try {
      if (serial) adb.setSerial(serial);

      // Query MediaStore for the latest image using the exact command you provided
      const queryResult = await adb.runAdb([
        "shell", 
        "content", "query",
        "--uri", "content://media/external/images/media",
        "--projection", "_id,date_added",
        "--sort", "date_added DESC",
        "--limit", "1"
      ]);

      if (!queryResult.ok || !queryResult.data) {
        return { ok: false, error: "Failed to query MediaStore" };
      }

      console.log("MediaStore query output:", queryResult.data);

      // Parse the query result to extract the image ID
      const lines = queryResult.data.trim().split('\n');
      if (lines.length < 2) {
        return { ok: false, error: "No images found in MediaStore" };
      }

      // Try multiple parsing patterns for different Android versions
      const dataLine = lines[1];
      console.log("Parsing data line:", dataLine);
      
      // Pattern 1: Row: 0 _id=123, date_added=1234567890
      let idMatch = dataLine.match(/_id=(\d+)/);
      
      // Pattern 2: 123,1234567890 (just comma-separated values)
      if (!idMatch) {
        const parts = dataLine.split(',');
        if (parts.length >= 1 && /^\d+$/.test(parts[0].trim())) {
          idMatch = [null, parts[0].trim()];
        }
      }
      
      // Pattern 3: Row: 0 123, 1234567890
      if (!idMatch) {
        const rowMatch = dataLine.match(/Row:\s*\d+\s+(\d+)/);
        if (rowMatch) {
          idMatch = [null, rowMatch[1]];
        }
      }
      
      if (!idMatch) {
        return { ok: false, error: `Could not parse image ID from MediaStore query. Output: "${dataLine}"` };
      }

      const imageId = idMatch[1];
      const contentUri = `content://media/external/images/media/${imageId}`;

      return { ok: true, data: contentUri };
    } catch (error: any) {
      return { ok: false, error: error?.message || "Failed to get latest image URI" };
    }
  }
});

export const shareSendImage = createTool({
  id: "share.sendImage",
  description: "Share an image using ACTION_SEND intent with READ_GRANT permission",
  inputSchema: z.object({
    package: z.string().describe("Target package to share to (e.g., 'com.slack')"),
    contentUri: z.string().describe("Content URI of the image to share"),
    text: z.string().optional().describe("Optional text to include with the image"),
    serial: z.string().optional().describe("Device serial (optional)")
  }),
  outputSchema: z.object({
    ok: z.boolean(),
    data: z.string().optional(),
    error: z.string().optional()
  }),
  execute: async ({ context: { package: pkg, contentUri, text, serial } }): Promise<ToolResult<string>> => {
    try {
      if (serial) adb.setSerial(serial);

      const args = [
        "shell", "am", "start",
        "-a", "android.intent.action.SEND",
        "-t", "image/*",
        "--grant-read-uri-permission",
        "--eu", "android.intent.extra.STREAM", contentUri
      ];

      if (text) {
        args.push("--es", "android.intent.extra.TEXT", text);
      }

      if (pkg) {
        args.push(pkg);
      }

      return await adb.runAdb(args);
    } catch (error: any) {
      return { ok: false, error: error?.message || "Failed to share image" };
    }
  }
});