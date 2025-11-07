/**
 * Claude Agent SDK Executor for Phone Automation
 * Uses Claude Agent SDK as the orchestrator for autonomous phone control
 */

import { query, type SDKMessage } from '@anthropic-ai/claude-agent-sdk';
import * as path from 'path';
import * as fs from 'fs';
import { adbToolsServer } from './adb-tools-mcp';

export interface ExecutionOptions {
  deviceSerial?: string;
  maxTurns?: number;
  model?: "sonnet" | "opus" | "haiku";
  verbose?: boolean;
}

export interface ExecutionResult {
  success: boolean;
  summary?: string;
  error?: string;
  messages: SDKMessage[];
  stepsExecuted: number;
}

/**
 * Claude SDK-based Phone Automation Executor
 */
export class ClaudeSdkExecutor {
  private verbose: boolean = false;

  constructor(verbose: boolean = false) {
    this.verbose = verbose;
  }

  /**
   * Execute a phone automation goal using Claude Agent SDK
   */
  async executeGoal(
    goal: string,
    options: ExecutionOptions = {}
  ): Promise<ExecutionResult> {
    const {
      deviceSerial,
      maxTurns = 50,
      model = "sonnet",
      verbose = this.verbose
    } = options;

    // Ensure agent directory exists
    const agentDir = path.join(process.cwd(), 'agent');
    if (!fs.existsSync(agentDir)) {
      fs.mkdirSync(agentDir, { recursive: true });
    }

    const messages: SDKMessage[] = [];
    let stepsExecuted = 0;

    try {
      // Create enhanced prompt with phone automation context
      const enhancedPrompt = this.buildPrompt(goal, deviceSerial);

      if (verbose) {
        console.log('🎯 Goal:', goal);
        console.log('📱 Device Serial:', deviceSerial || 'auto-detect');
        console.log('🤖 Model:', model);
        console.log('🔄 Max Turns:', maxTurns);
        console.log('\n' + '='.repeat(60) + '\n');
      }

      // Query Claude Agent SDK
      const queryIterator = query({
        prompt: enhancedPrompt,
        options: {
          cwd: agentDir,
          maxTurns,
          model,
          mcpServers: {
            adb: adbToolsServer
          },
          allowedTools: [
            // ADB MCP tools
            'mcp__adb__device_get_info',
            'mcp__adb__device_wake',
            'mcp__adb__device_keyevent',
            'mcp__adb__app_launch',
            'mcp__adb__app_get_current',
            'mcp__adb__app_list_installed',
            'mcp__adb__input_tap',
            'mcp__adb__input_swipe',
            'mcp__adb__input_type_text',
            'mcp__adb__ui_dump',
            'mcp__adb__ui_find_by_text',
            'mcp__adb__ui_find_by_desc',
            'mcp__adb__ui_tap_by_text',
            'mcp__adb__ui_tap_by_desc',
            'mcp__adb__media_screenshot',
            // Built-in tools
            'Bash',
            'Read',
            'Write',
            'TodoWrite'
          ]
        }
      });

      // Stream messages
      for await (const message of queryIterator) {
        messages.push(message);

        if (verbose) {
          this.logMessage(message);
        }

        // Count tool uses as steps
        if (message.type === 'tool_use') {
          stepsExecuted++;
        }
      }

      // Extract final summary
      const summary = this.extractSummary(messages);

      if (verbose) {
        console.log('\n' + '='.repeat(60));
        console.log('✅ Execution completed');
        console.log('📊 Steps executed:', stepsExecuted);
        console.log('💬 Total messages:', messages.length);
        console.log('='.repeat(60) + '\n');
      }

      return {
        success: true,
        summary,
        messages,
        stepsExecuted
      };

    } catch (error: any) {
      if (verbose) {
        console.error('❌ Execution failed:', error.message);
      }

      return {
        success: false,
        error: error.message || 'Unknown error',
        messages,
        stepsExecuted
      };
    }
  }

  /**
   * Build an enhanced prompt with phone automation context
   */
  private buildPrompt(goal: string, deviceSerial?: string): string {
    return `You are an expert Android phone automation assistant. Your goal is to complete the following task on an Android device using ADB (Android Debug Bridge) tools.

**TASK**: ${goal}

**AVAILABLE TOOLS**:
You have access to comprehensive ADB tools via the MCP server (prefixed with mcp__adb__):

**Device Tools**:
- device_get_info: Get screen dimensions, density, orientation, focused app
- device_wake: Wake device and unlock with swipe
- device_keyevent: Send key events (BACK, HOME, etc.)

**App Tools**:
- app_launch: Launch apps via intent (package name or action)
- app_get_current: Get currently focused app
- app_list_installed: List all installed apps

**Input Tools**:
- input_tap: Tap at x,y coordinates
- input_swipe: Perform swipe gestures
- input_type_text: Type text into focused input field

**UI Tools** (Critical for finding tappable elements):
- ui_dump: Dump full UI hierarchy with all elements
- ui_find_by_text: Find elements by their text content
- ui_find_by_desc: Find elements by content-description
- ui_tap_by_text: Find and tap element by text
- ui_tap_by_desc: Find and tap element by description

**Media Tools**:
- media_screenshot: Take screenshots

**STRATEGY**:
1. **Start by getting device info** to understand screen dimensions
2. **Use UI tools to discover elements** - always dump UI or search for elements before tapping
3. **Prefer UI selectors over pixel coordinates** - use tap_by_text/tap_by_desc when possible
4. **Verify actions** - take screenshots or check UI after important actions
5. **Be patient** - allow time for apps to load and animations to complete
6. **Adapt to failures** - if an action fails, try alternative approaches

${deviceSerial ? `**DEVICE SERIAL**: ${deviceSerial}` : '**DEVICE**: Auto-detect first connected device'}

**IMPORTANT**:
- All ADB tool calls should include the serial parameter if a device serial is provided
- Always check tool results for success/failure
- Use TodoWrite to track your progress on multi-step tasks
- If you encounter errors, explain what went wrong and try alternative approaches

Begin working on the task now. Think step-by-step and use the tools methodically.`;
  }

  /**
   * Log a message in a formatted way
   */
  private logMessage(message: SDKMessage): void {
    switch (message.type) {
      case 'assistant':
        if (message.message?.content) {
          const textContent = message.message.content.find((c: any) => c.type === 'text');
          if (textContent && 'text' in textContent) {
            console.log('🤖 Assistant:', textContent.text.substring(0, 200));
          }
        }
        break;

      case 'tool_use':
        if ('tool_use' in message) {
          console.log(`🔧 Tool: ${message.tool_use?.name}`);
          if (this.verbose) {
            console.log(`   Input:`, JSON.stringify(message.tool_use?.input).substring(0, 100));
          }
        }
        break;

      case 'result':
        if ('tool_result' in message) {
          const result = message.tool_result;
          if (result?.content) {
            const text = result.content.find((c: any) => c.type === 'text');
            if (text && 'text' in text) {
              const parsed = JSON.parse(text.text);
              if (parsed.success) {
                console.log('   ✓ Success');
              } else {
                console.log('   ✗ Failed:', parsed.error);
              }
            }
          }
        }
        break;

      case 'thinking':
        if (this.verbose && 'thinking' in message) {
          console.log('💭 Thinking:', message.thinking?.substring(0, 100));
        }
        break;
    }
  }

  /**
   * Extract final summary from messages
   */
  private extractSummary(messages: SDKMessage[]): string {
    // Find the last assistant message
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i];
      if (msg.type === 'assistant' && msg.message?.content) {
        const textContent = msg.message.content.find((c: any) => c.type === 'text');
        if (textContent && 'text' in textContent) {
          return textContent.text;
        }
      }
    }

    return 'Task completed';
  }

  /**
   * Execute a single ADB action directly
   */
  async executeSingleAction(
    toolName: string,
    params: Record<string, any>,
    options: ExecutionOptions = {}
  ): Promise<ExecutionResult> {
    const goal = `Execute a single action: ${toolName} with parameters ${JSON.stringify(params)}`;
    return this.executeGoal(goal, { ...options, maxTurns: 5 });
  }
}

// Export singleton instance
export const claudeSdkExecutor = new ClaudeSdkExecutor(true);
