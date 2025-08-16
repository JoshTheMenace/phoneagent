import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { AdbWrapper } from "./adb-wrapper";
import { ToolResult } from "./types";

const adb = new AdbWrapper();

export const inputTap = createTool({
  id: "input.tap",
  description: "Tap at specific coordinates on the screen",
  inputSchema: z.object({
    x: z.number().describe("X coordinate"),
    y: z.number().describe("Y coordinate"),
    serial: z.string().optional().describe("Device serial (optional)")
  }),
  outputSchema: z.object({
    ok: z.boolean(),
    data: z.string().optional(),
    error: z.string().optional()
  }),
  execute: async ({ context: { x, y, serial } }): Promise<ToolResult<string>> => {
    if (serial) adb.setSerial(serial);
    return await adb.runAdb([
      "shell", "input", "tap", 
      x.toString(), y.toString()
    ]);
  }
});

export const inputSwipe = createTool({
  id: "input.swipe",
  description: "Swipe from one point to another",
  inputSchema: z.object({
    x1: z.number().describe("Starting X coordinate"),
    y1: z.number().describe("Starting Y coordinate"),
    x2: z.number().describe("Ending X coordinate"),
    y2: z.number().describe("Ending Y coordinate"),
    durationMs: z.number().optional().default(500).describe("Swipe duration in milliseconds"),
    serial: z.string().optional().describe("Device serial (optional)")
  }),
  outputSchema: z.object({
    ok: z.boolean(),
    data: z.string().optional(),
    error: z.string().optional()
  }),
  execute: async ({ context: { x1, y1, x2, y2, durationMs = 500, serial } }): Promise<ToolResult<string>> => {
    if (serial) adb.setSerial(serial);
    return await adb.runAdb([
      "shell", "input", "swipe",
      x1.toString(), y1.toString(),
      x2.toString(), y2.toString(),
      durationMs.toString()
    ]);
  }
});

export const inputLongPress = createTool({
  id: "input.longPress",
  description: "Long press at specific coordinates",
  inputSchema: z.object({
    x: z.number().describe("X coordinate"),
    y: z.number().describe("Y coordinate"),
    durationMs: z.number().optional().default(1000).describe("Long press duration in milliseconds"),
    serial: z.string().optional().describe("Device serial (optional)")
  }),
  outputSchema: z.object({
    ok: z.boolean(),
    data: z.string().optional(),
    error: z.string().optional()
  }),
  execute: async ({ context: { x, y, durationMs = 1000, serial } }): Promise<ToolResult<string>> => {
    if (serial) adb.setSerial(serial);
    
    // Long press is implemented as a swipe with the same start and end coordinates
    return await adb.runAdb([
      "shell", "input", "swipe",
      x.toString(), y.toString(),
      x.toString(), y.toString(),
      durationMs.toString()
    ]);
  }
});

export const inputTypeText = createTool({
  id: "input.typeText",
  description: "Type text on the device (escapes for ADB input)",
  inputSchema: z.object({
    text: z.string().describe("Text to type"),
    serial: z.string().optional().describe("Device serial (optional)")
  }),
  outputSchema: z.object({
    ok: z.boolean(),
    data: z.string().optional(),
    error: z.string().optional()
  }),
  execute: async ({ context: { text, serial } }): Promise<ToolResult<string>> => {
    if (serial) adb.setSerial(serial);
    
    // Escape special characters for ADB input
    const escapedText = text
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"')
      .replace(/'/g, "\\'")
      .replace(/\s/g, '%s')
      .replace(/&/g, '\\&')
      .replace(/</g, '\\<')
      .replace(/>/g, '\\>')
      .replace(/\|/g, '\\|')
      .replace(/;/g, '\\;')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)')
      .replace(/\$/g, '\\$')
      .replace(/`/g, '\\`')
      .replace(/\*/g, '\\*')
      .replace(/\?/g, '\\?')
      .replace(/\[/g, '\\[')
      .replace(/\]/g, '\\]')
      .replace(/\{/g, '\\{')
      .replace(/\}/g, '\\}');

    return await adb.runAdb(["shell", "input", "text", escapedText]);
  }
});