/**
 * Demo script for Claude Agent SDK Phone Automation
 * Tests the new SDK-based orchestrator
 */

import { claudeSdkExecutor } from './executor';

async function main() {
  console.log('🚀 Claude Agent SDK Phone Automation Demo\n');
  console.log('=' .repeat(60));

  // Check for Anthropic API key
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error('❌ Error: ANTHROPIC_API_KEY environment variable not set');
    console.error('Please set your Anthropic API key:');
    console.error('  export ANTHROPIC_API_KEY="your-api-key-here"');
    process.exit(1);
  }

  // Example goals to test
  const examples = [
    {
      name: 'Simple Device Info',
      goal: 'Get the device information including screen size and current app',
      maxTurns: 5
    },
    {
      name: 'Wake and Unlock',
      goal: 'Wake up the device and unlock it',
      maxTurns: 3
    },
    {
      name: 'Launch Camera',
      goal: 'Open the camera app',
      maxTurns: 5
    },
    {
      name: 'Complex Task',
      goal: 'Open camera, switch to front camera, and take a photo',
      maxTurns: 15
    }
  ];

  // Get device serial from command line or use auto-detect
  const deviceSerial = process.argv[2];

  // Get example index from command line or use 0
  const exampleIndex = parseInt(process.argv[3] || '0');

  if (exampleIndex >= examples.length) {
    console.error(`❌ Invalid example index. Choose 0-${examples.length - 1}`);
    process.exit(1);
  }

  const example = examples[exampleIndex];

  console.log(`\n📝 Running Example ${exampleIndex}: ${example.name}`);
  console.log(`🎯 Goal: "${example.goal}"`);
  console.log('=' .repeat(60) + '\n');

  try {
    const result = await claudeSdkExecutor.executeGoal(example.goal, {
      deviceSerial,
      maxTurns: example.maxTurns,
      model: 'sonnet',
      verbose: true
    });

    console.log('\n' + '=' .repeat(60));
    if (result.success) {
      console.log('✅ SUCCESS');
      console.log('\n📊 Statistics:');
      console.log(`  - Steps executed: ${result.stepsExecuted}`);
      console.log(`  - Total messages: ${result.messages.length}`);
      if (result.summary) {
        console.log(`\n📝 Summary:\n${result.summary}`);
      }
    } else {
      console.log('❌ FAILED');
      if (result.error) {
        console.log(`\n⚠️  Error: ${result.error}`);
      }
    }
    console.log('=' .repeat(60));

  } catch (error: any) {
    console.error('\n❌ Unexpected error:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

// Run demo
main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
