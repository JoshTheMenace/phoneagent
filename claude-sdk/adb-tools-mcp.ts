/**
 * Claude Agent SDK MCP Server for ADB (Android Debug Bridge) Tools
 * Provides comprehensive Android device automation capabilities
 */

import { tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { AdbWrapper } from "../mastra/tools/adb/adb-wrapper";
import type { ToolResult, DeviceInfo, UiNode } from "../mastra/tools/adb/types";

// Import existing UI parsing utilities
import { uiParseXml, uiFindByText, uiFindByDesc, uiFindByRes } from "../mastra/tools/adb/ui-tools";

const adb = new AdbWrapper();

// Helper function to convert ToolResult to MCP format
function toMcpResult<T>(result: ToolResult<T>) {
  if (result.ok) {
    return {
      content: [{
        type: "text" as const,
        text: JSON.stringify({ success: true, data: result.data }, null, 2)
      }]
    };
  } else {
    return {
      content: [{
        type: "text" as const,
        text: JSON.stringify({ success: false, error: result.error }, null, 2)
      }]
    };
  }
}

/**
 * ADB Tools MCP Server
 * Exposes all Android automation tools to Claude Agent SDK
 */
export const adbToolsServer = createSdkMcpServer({
  name: "adb",
  version: "1.0.0",
  tools: [
    // ==================== DEVICE TOOLS ====================

    tool(
      "device_get_info",
      "Get device information including width, height, density, orientation, and focused component",
      {
        serial: z.string().optional().describe("Device serial (optional)")
      },
      async (args) => {
        try {
          if (args.serial) adb.setSerial(args.serial);

          const sizeResult = await adb.runAdb(["shell", "wm", "size"]);
          if (!sizeResult.ok) return toMcpResult(sizeResult);

          const densityResult = await adb.runAdb(["shell", "wm", "density"]);
          if (!densityResult.ok) return toMcpResult(densityResult);

          const orientationResult = await adb.runAdb(["shell", "dumpsys", "input", "|", "grep", "'SurfaceOrientation'"]);
          const focusResult = await adb.runAdb(["shell", "dumpsys", "window", "windows", "|", "grep", "-E", "'mCurrentFocus|mFocusedApp'"]);

          const sizeMatch = sizeResult.data?.match(/(\d+)x(\d+)/);
          const width = sizeMatch ? parseInt(sizeMatch[1]) : 1080;
          const height = sizeMatch ? parseInt(sizeMatch[2]) : 2340;

          const densityMatch = densityResult.data?.match(/(\d+)/);
          const density = densityMatch ? parseInt(densityMatch[1]) : 420;

          const orientationMatch = orientationResult.data?.match(/SurfaceOrientation:\s*(\d+)/);
          const orientation = orientationMatch ? parseInt(orientationMatch[1]) : 0;

          const focusMatch = focusResult.data?.match(/mCurrentFocus=Window\{[^}]*\s+([^}]+)\}/);
          const focusComponent = focusMatch?.[1];

          return toMcpResult({
            ok: true,
            data: { width, height, density, orientation, focusComponent }
          });
        } catch (error: any) {
          return toMcpResult({ ok: false, error: error?.message || "Failed to get device info" });
        }
      }
    ),

    tool(
      "device_wake",
      "Wake up the device screen and perform unlock swipe",
      {
        includeSwipe: z.boolean().optional().default(true).describe("Automatically perform unlock swipe after wake"),
        serial: z.string().optional().describe("Device serial (optional)")
      },
      async (args) => {
        try {
          if (args.serial) adb.setSerial(args.serial);

          const wakeResult = await adb.runAdb(["shell", "input", "keyevent", "224"]);
          if (!wakeResult.ok) return toMcpResult(wakeResult);

          if (args.includeSwipe) {
            await new Promise(resolve => setTimeout(resolve, 500));
            const swipeResult = await adb.runAdb([
              "shell", "input", "swipe", "500", "1800", "500", "600", "300"
            ]);

            if (!swipeResult.ok) {
              return toMcpResult({
                ok: false,
                error: `Wake succeeded but swipe failed: ${swipeResult.error}`
              });
            }

            return toMcpResult({
              ok: true,
              data: `Device woken and unlock swipe performed`
            });
          }

          return toMcpResult(wakeResult);
        } catch (error: any) {
          return toMcpResult({ ok: false, error: error?.message });
        }
      }
    ),

    tool(
      "device_keyevent",
      "Send a key event to the device (e.g., BACK, HOME, POWER)",
      {
        key: z.string().describe("Key code number or name (e.g., '4', 'KEYCODE_BACK', 'back', 'home')"),
        serial: z.string().optional().describe("Device serial (optional)")
      },
      async (args) => {
        try {
          if (args.serial) adb.setSerial(args.serial);

          const keyMappings: { [key: string]: string } = {
            'power': '224',
            'wake': '224',
            'back': 'KEYCODE_BACK',
            'home': 'KEYCODE_HOME',
          };

          const keycode = keyMappings[args.key.toLowerCase()] || args.key;
          const result = await adb.runAdb(["shell", "input", "keyevent", keycode]);
          return toMcpResult(result);
        } catch (error: any) {
          return toMcpResult({ ok: false, error: error?.message });
        }
      }
    ),

    // ==================== APP TOOLS ====================

    tool(
      "app_launch",
      "Launch an app using Android intent. Provide package name, action, data, or category.",
      {
        packageOrAction: z.string().describe("Package name (e.g., 'com.android.camera2') or action (e.g., 'android.intent.action.VIEW')"),
        action: z.string().optional().describe("Intent action (e.g., 'android.media.action.STILL_IMAGE_CAMERA')"),
        data: z.string().optional().describe("Intent data URI"),
        category: z.string().optional().describe("Intent category"),
        serial: z.string().optional().describe("Device serial (optional)")
      },
      async (args) => {
        try {
          if (args.serial) adb.setSerial(args.serial);

          let cmd = ["shell", "am", "start"];

          if (args.action) {
            cmd.push("-a", args.action);
          } else if (args.packageOrAction.includes(".")) {
            cmd.push("-n", args.packageOrAction);
          } else {
            cmd.push("-a", args.packageOrAction);
          }

          if (args.data) cmd.push("-d", args.data);
          if (args.category) cmd.push("-c", args.category);

          const result = await adb.runAdb(cmd);
          return toMcpResult(result);
        } catch (error: any) {
          return toMcpResult({ ok: false, error: error?.message });
        }
      }
    ),

    tool(
      "app_get_current",
      "Get the currently focused app package and activity name",
      {
        serial: z.string().optional().describe("Device serial (optional)")
      },
      async (args) => {
        try {
          if (args.serial) adb.setSerial(args.serial);

          const result = await adb.runAdb([
            "shell", "dumpsys", "window", "windows", "|",
            "grep", "-E", "'mCurrentFocus|mFocusedApp'", "|",
            "head", "-1"
          ]);

          if (!result.ok) return toMcpResult(result);

          const match = result.data?.match(/([a-zA-Z0-9_.]+)\/([a-zA-Z0-9_.]+)/);
          if (match) {
            return toMcpResult({
              ok: true,
              data: { package: match[1], activity: match[2] }
            });
          }

          return toMcpResult({ ok: false, error: "Could not parse current app" });
        } catch (error: any) {
          return toMcpResult({ ok: false, error: error?.message });
        }
      }
    ),

    tool(
      "app_list_installed",
      "List all installed apps on the device",
      {
        serial: z.string().optional().describe("Device serial (optional)")
      },
      async (args) => {
        try {
          if (args.serial) adb.setSerial(args.serial);

          const result = await adb.runAdb(["shell", "pm", "list", "packages"]);
          if (!result.ok) return toMcpResult(result);

          const packages = result.data
            ?.split('\n')
            .filter(line => line.startsWith('package:'))
            .map(line => line.replace('package:', '').trim())
            .filter(Boolean);

          return toMcpResult({ ok: true, data: packages });
        } catch (error: any) {
          return toMcpResult({ ok: false, error: error?.message });
        }
      }
    ),

    // ==================== INPUT TOOLS ====================

    tool(
      "input_tap",
      "Tap at specific x,y coordinates on the screen",
      {
        x: z.number().describe("X coordinate in pixels"),
        y: z.number().describe("Y coordinate in pixels"),
        serial: z.string().optional().describe("Device serial (optional)")
      },
      async (args) => {
        try {
          if (args.serial) adb.setSerial(args.serial);

          const result = await adb.runAdb([
            "shell", "input", "tap",
            args.x.toString(),
            args.y.toString()
          ]);

          return toMcpResult(result);
        } catch (error: any) {
          return toMcpResult({ ok: false, error: error?.message });
        }
      }
    ),

    tool(
      "input_swipe",
      "Perform a swipe gesture from (x1,y1) to (x2,y2)",
      {
        x1: z.number().describe("Start X coordinate"),
        y1: z.number().describe("Start Y coordinate"),
        x2: z.number().describe("End X coordinate"),
        y2: z.number().describe("End Y coordinate"),
        duration: z.number().optional().default(300).describe("Duration in milliseconds"),
        serial: z.string().optional().describe("Device serial (optional)")
      },
      async (args) => {
        try {
          if (args.serial) adb.setSerial(args.serial);

          const result = await adb.runAdb([
            "shell", "input", "swipe",
            args.x1.toString(),
            args.y1.toString(),
            args.x2.toString(),
            args.y2.toString(),
            args.duration.toString()
          ]);

          return toMcpResult(result);
        } catch (error: any) {
          return toMcpResult({ ok: false, error: error?.message });
        }
      }
    ),

    tool(
      "input_type_text",
      "Type text into the currently focused input field",
      {
        text: z.string().describe("Text to type"),
        serial: z.string().optional().describe("Device serial (optional)")
      },
      async (args) => {
        try {
          if (args.serial) adb.setSerial(args.serial);

          // Escape special characters for ADB shell
          const escaped = args.text
            .replace(/\\/g, '\\\\')
            .replace(/"/g, '\\"')
            .replace(/'/g, "\\'")
            .replace(/ /g, '%s');

          const result = await adb.runAdb([
            "shell", "input", "text", escaped
          ]);

          return toMcpResult(result);
        } catch (error: any) {
          return toMcpResult({ ok: false, error: error?.message });
        }
      }
    ),

    // ==================== UI TOOLS ====================

    tool(
      "ui_dump",
      "Dump the current UI hierarchy as XML. Use this to discover tappable elements.",
      {
        serial: z.string().optional().describe("Device serial (optional)")
      },
      async (args) => {
        try {
          if (args.serial) adb.setSerial(args.serial);

          // Dump UI to device
          await adb.runAdb(["shell", "uiautomator", "dump", "/sdcard/window_dump.xml"]);

          // Pull the dump file
          const result = await adb.runAdb(["shell", "cat", "/sdcard/window_dump.xml"]);

          if (!result.ok) return toMcpResult(result);

          // Parse XML to structured nodes
          const nodes = await uiParseXml(result.data || "");

          return toMcpResult({
            ok: true,
            data: {
              xml: result.data,
              nodeCount: nodes.length,
              nodes: nodes.slice(0, 100) // Limit to first 100 nodes to avoid huge responses
            }
          });
        } catch (error: any) {
          return toMcpResult({ ok: false, error: error?.message });
        }
      }
    ),

    tool(
      "ui_find_by_text",
      "Find UI elements by their text content. Returns nodes with bounds that can be tapped.",
      {
        text: z.string().describe("Text to search for (partial match)"),
        exact: z.boolean().optional().default(false).describe("Require exact match"),
        serial: z.string().optional().describe("Device serial (optional)")
      },
      async (args) => {
        try {
          if (args.serial) adb.setSerial(args.serial);

          // Dump UI
          await adb.runAdb(["shell", "uiautomator", "dump", "/sdcard/window_dump.xml"]);
          const dumpResult = await adb.runAdb(["shell", "cat", "/sdcard/window_dump.xml"]);

          if (!dumpResult.ok) return toMcpResult(dumpResult);

          const nodes = await uiParseXml(dumpResult.data || "");
          const found = uiFindByText(nodes, args.text, args.exact);

          return toMcpResult({
            ok: true,
            data: {
              count: found.length,
              nodes: found
            }
          });
        } catch (error: any) {
          return toMcpResult({ ok: false, error: error?.message });
        }
      }
    ),

    tool(
      "ui_find_by_desc",
      "Find UI elements by their content-description attribute",
      {
        desc: z.string().describe("Content description to search for"),
        exact: z.boolean().optional().default(false).describe("Require exact match"),
        serial: z.string().optional().describe("Device serial (optional)")
      },
      async (args) => {
        try {
          if (args.serial) adb.setSerial(args.serial);

          await adb.runAdb(["shell", "uiautomator", "dump", "/sdcard/window_dump.xml"]);
          const dumpResult = await adb.runAdb(["shell", "cat", "/sdcard/window_dump.xml"]);

          if (!dumpResult.ok) return toMcpResult(dumpResult);

          const nodes = await uiParseXml(dumpResult.data || "");
          const found = uiFindByDesc(nodes, args.desc, args.exact);

          return toMcpResult({
            ok: true,
            data: {
              count: found.length,
              nodes: found
            }
          });
        } catch (error: any) {
          return toMcpResult({ ok: false, error: error?.message });
        }
      }
    ),

    tool(
      "ui_tap_by_text",
      "Find an element by text and tap it at its center",
      {
        text: z.string().describe("Text to search for"),
        exact: z.boolean().optional().default(false).describe("Require exact match"),
        serial: z.string().optional().describe("Device serial (optional)")
      },
      async (args) => {
        try {
          if (args.serial) adb.setSerial(args.serial);

          await adb.runAdb(["shell", "uiautomator", "dump", "/sdcard/window_dump.xml"]);
          const dumpResult = await adb.runAdb(["shell", "cat", "/sdcard/window_dump.xml"]);

          if (!dumpResult.ok) return toMcpResult(dumpResult);

          const nodes = await uiParseXml(dumpResult.data || "");
          const found = uiFindByText(nodes, args.text, args.exact);

          if (found.length === 0) {
            return toMcpResult({ ok: false, error: `No element found with text: ${args.text}` });
          }

          // Tap the first match
          const node = found[0];
          const centerX = Math.floor((node.bounds.left + node.bounds.right) / 2);
          const centerY = Math.floor((node.bounds.top + node.bounds.bottom) / 2);

          const tapResult = await adb.runAdb([
            "shell", "input", "tap", centerX.toString(), centerY.toString()
          ]);

          return toMcpResult({
            ok: tapResult.ok,
            data: `Tapped element at (${centerX}, ${centerY})`,
            error: tapResult.error
          });
        } catch (error: any) {
          return toMcpResult({ ok: false, error: error?.message });
        }
      }
    ),

    tool(
      "ui_tap_by_desc",
      "Find an element by content-description and tap it at its center",
      {
        desc: z.string().describe("Content description to search for"),
        exact: z.boolean().optional().default(false).describe("Require exact match"),
        serial: z.string().optional().describe("Device serial (optional)")
      },
      async (args) => {
        try {
          if (args.serial) adb.setSerial(args.serial);

          await adb.runAdb(["shell", "uiautomator", "dump", "/sdcard/window_dump.xml"]);
          const dumpResult = await adb.runAdb(["shell", "cat", "/sdcard/window_dump.xml"]);

          if (!dumpResult.ok) return toMcpResult(dumpResult);

          const nodes = await uiParseXml(dumpResult.data || "");
          const found = uiFindByDesc(nodes, args.desc, args.exact);

          if (found.length === 0) {
            return toMcpResult({ ok: false, error: `No element found with description: ${args.desc}` });
          }

          const node = found[0];
          const centerX = Math.floor((node.bounds.left + node.bounds.right) / 2);
          const centerY = Math.floor((node.bounds.top + node.bounds.bottom) / 2);

          const tapResult = await adb.runAdb([
            "shell", "input", "tap", centerX.toString(), centerY.toString()
          ]);

          return toMcpResult({
            ok: tapResult.ok,
            data: `Tapped element at (${centerX}, ${centerY})`,
            error: tapResult.error
          });
        } catch (error: any) {
          return toMcpResult({ ok: false, error: error?.message });
        }
      }
    ),

    // ==================== MEDIA TOOLS ====================

    tool(
      "media_screenshot",
      "Take a screenshot of the device screen. Returns base64 encoded PNG.",
      {
        savePath: z.string().optional().describe("Optional local path to save screenshot"),
        serial: z.string().optional().describe("Device serial (optional)")
      },
      async (args) => {
        try {
          if (args.serial) adb.setSerial(args.serial);

          const devicePath = "/sdcard/screenshot.png";

          // Take screenshot on device
          const screenshotResult = await adb.runAdb([
            "shell", "screencap", "-p", devicePath
          ]);

          if (!screenshotResult.ok) return toMcpResult(screenshotResult);

          // Pull to temporary location
          const tmpPath = args.savePath || "/tmp/screenshot.png";
          const pullResult = await adb.runAdb(["pull", devicePath, tmpPath]);

          if (!pullResult.ok) return toMcpResult(pullResult);

          // Read and encode as base64
          const fs = require('fs');
          const imageBuffer = fs.readFileSync(tmpPath);
          const base64Image = imageBuffer.toString('base64');

          return toMcpResult({
            ok: true,
            data: {
              path: tmpPath,
              base64: base64Image.substring(0, 100) + "...", // Truncate for response
              size: imageBuffer.length
            }
          });
        } catch (error: any) {
          return toMcpResult({ ok: false, error: error?.message });
        }
      }
    ),
  ]
});
