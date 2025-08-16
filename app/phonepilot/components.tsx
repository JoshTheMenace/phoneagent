"use client";

import { useState, useEffect, useRef } from "react";
import { executeGoal, executeSingleAdbAction, runDemoSuite, getDeviceInfo, takeScreenshot } from "./actions";

interface DeviceInfo {
  width: number;
  height: number;
  density: number;
  orientation: number;
  focusComponent?: string;
}

interface ExecutionStep {
  step: number;
  action: string;
  params: any;
  success: boolean;
  result?: any;
  error?: string;
  timestamp: number;
}

interface ExecutionResult {
  success: boolean;
  status: string;
  steps: ExecutionStep[];
  summary?: string;
  error?: string;
}

export function GoalExecutor() {
  const [result, setResult] = useState<ExecutionResult | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(formData: FormData) {
    setLoading(true);
    setResult(null);
    
    try {
      const res = await executeGoal(formData);
      setResult(res);
    } catch (error: any) {
      setResult({ success: false, status: "error", steps: [], error: error.message });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="bg-gray-900 p-6 rounded-lg border border-gray-700">
      <h2 className="text-xl font-bold text-white mb-4">🎯 Goal Executor</h2>
      
      <form action={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-300 mb-2">
            Goal Description
          </label>
          <textarea
            name="goal"
            placeholder="Enter your automation goal (e.g., 'Open Camera, flip, take a photo, share to Slack')"
            className="w-full px-3 py-2 bg-gray-800 border border-gray-600 rounded-md text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            rows={3}
            required
          />
        </div>
        
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Max Steps
            </label>
            <input
              type="number"
              name="maxSteps"
              defaultValue="20"
              min="1"
              max="50"
              className="w-full px-3 py-2 bg-gray-800 border border-gray-600 rounded-md text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Device Serial (optional)
            </label>
            <input
              type="text"
              name="deviceSerial"
              placeholder="Auto-detect"
              className="w-full px-3 py-2 bg-gray-800 border border-gray-600 rounded-md text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
        
        <button
          type="submit"
          disabled={loading}
          className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 text-white font-medium py-2 px-4 rounded-md transition-colors"
        >
          {loading ? "Executing..." : "Execute Goal"}
        </button>
      </form>

      {result && (
        <div className="mt-6">
          <div className={`p-4 rounded-md ${result.success ? 'bg-green-900 border border-green-700' : 'bg-red-900 border border-red-700'}`}>
            <h3 className="font-bold text-white mb-2">
              {result.success ? "✅ Success" : "❌ Failed"}
            </h3>
            <p className="text-gray-300">Status: {result.status}</p>
            {result.summary && <p className="text-gray-300">Summary: {result.summary}</p>}
            {result.error && <p className="text-red-300">Error: {result.error}</p>}
            <p className="text-gray-400 text-sm">Completed in {result.steps.length} steps</p>
          </div>

          {result.steps.length > 0 && (
            <div className="mt-4">
              <h4 className="font-medium text-white mb-2">Execution Steps:</h4>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {result.steps.map((step, index) => (
                  <div key={index} className="bg-gray-800 p-3 rounded border border-gray-600">
                    <div className="flex justify-between items-start">
                      <span className="text-sm font-medium text-white">
                        Step {step.step}: {step.action}
                      </span>
                      <span className={`text-xs px-2 py-1 rounded ${step.success ? 'bg-green-800 text-green-300' : 'bg-red-800 text-red-300'}`}>
                        {step.success ? 'SUCCESS' : 'FAILED'}
                      </span>
                    </div>
                    <pre className="text-xs text-gray-400 mt-1 whitespace-pre-wrap">
                      {JSON.stringify(step.params, null, 2)}
                    </pre>
                    {step.error && (
                      <p className="text-xs text-red-300 mt-1">{step.error}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function DeviceMonitor() {
  const [deviceInfo, setDeviceInfo] = useState<DeviceInfo | null>(null);
  const [screenshotPath, setScreenshotPath] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function refreshDeviceInfo() {
    setLoading(true);
    try {
      const formData = new FormData();
      const result = await getDeviceInfo(formData);
      if (result.ok && result.data) {
        setDeviceInfo(result.data);
      }
    } catch (error) {
      console.error("Failed to get device info:", error);
    } finally {
      setLoading(false);
    }
  }

  async function captureScreenshot() {
    setLoading(true);
    try {
      const formData = new FormData();
      const result = await takeScreenshot(formData);
      if (result.ok && result.data) {
        setScreenshotPath(result.data.path);
      }
    } catch (error) {
      console.error("Failed to take screenshot:", error);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refreshDeviceInfo();
  }, []);

  return (
    <div className="bg-gray-900 p-6 rounded-lg border border-gray-700">
      <h2 className="text-xl font-bold text-white mb-4">📱 Device Monitor</h2>
      
      <div className="space-y-4">
        <div className="flex gap-2">
          <button
            onClick={refreshDeviceInfo}
            disabled={loading}
            className="bg-green-600 hover:bg-green-700 disabled:bg-gray-600 text-white px-4 py-2 rounded-md transition-colors"
          >
            {loading ? "Loading..." : "Refresh Info"}
          </button>
          
          <button
            onClick={captureScreenshot}
            disabled={loading}
            className="bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 text-white px-4 py-2 rounded-md transition-colors"
          >
            {loading ? "Capturing..." : "Screenshot"}
          </button>
        </div>

        {deviceInfo && (
          <div className="bg-gray-800 p-4 rounded border border-gray-600">
            <h3 className="font-medium text-white mb-2">Device Information</h3>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-gray-400">Resolution:</span>
                <span className="text-white ml-2">{deviceInfo.width} × {deviceInfo.height}</span>
              </div>
              <div>
                <span className="text-gray-400">Density:</span>
                <span className="text-white ml-2">{deviceInfo.density} DPI</span>
              </div>
              <div>
                <span className="text-gray-400">Orientation:</span>
                <span className="text-white ml-2">
                  {deviceInfo.orientation === 0 ? 'Portrait' : 
                   deviceInfo.orientation === 1 ? 'Landscape' :
                   deviceInfo.orientation === 2 ? 'Reverse Portrait' : 'Reverse Landscape'}
                </span>
              </div>
              {deviceInfo.focusComponent && (
                <div className="col-span-2">
                  <span className="text-gray-400">Focus:</span>
                  <span className="text-white ml-2 text-xs">{deviceInfo.focusComponent}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {screenshotPath && (
          <div className="bg-gray-800 p-4 rounded border border-gray-600">
            <h3 className="font-medium text-white mb-2">Latest Screenshot</h3>
            <p className="text-gray-400 text-sm">Saved to: {screenshotPath}</p>
            <p className="text-xs text-gray-500 mt-1">
              Note: Screenshots are saved on the device. In a full implementation, 
              they would be pulled and displayed here.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export function DemoRunner() {
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(formData: FormData) {
    setLoading(true);
    setResult(null);
    
    try {
      const res = await runDemoSuite(formData);
      setResult(res);
    } catch (error: any) {
      setResult({ success: false, error: error.message });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="bg-gray-900 p-6 rounded-lg border border-gray-700">
      <h2 className="text-xl font-bold text-white mb-4">🎬 Demo Suite</h2>
      
      <form action={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Phone PIN
            </label>
            <input
              type="password"
              name="pin"
              placeholder="For unlock demo"
              className="w-full px-3 py-2 bg-gray-800 border border-gray-600 rounded-md text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Slack Channel
            </label>
            <input
              type="text"
              name="channelName"
              defaultValue="general"
              className="w-full px-3 py-2 bg-gray-800 border border-gray-600 rounded-md text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Profile Count (Hinge)
            </label>
            <input
              type="number"
              name="profileCount"
              defaultValue="3"
              min="1"
              max="10"
              className="w-full px-3 py-2 bg-gray-800 border border-gray-600 rounded-md text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Device Serial (optional)
            </label>
            <input
              type="text"
              name="deviceSerial"
              placeholder="Auto-detect"
              className="w-full px-3 py-2 bg-gray-800 border border-gray-600 rounded-md text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
        
        <button
          type="submit"
          disabled={loading}
          className="w-full bg-orange-600 hover:bg-orange-700 disabled:bg-gray-600 text-white font-medium py-2 px-4 rounded-md transition-colors"
        >
          {loading ? "Running Demos..." : "Run All Demos"}
        </button>
      </form>

      {result && (
        <div className="mt-6">
          <div className="space-y-4">
            {Object.entries(result).map(([demoName, demoResult]: [string, any]) => {
              if (demoName === 'error' || !demoResult) return null;
              
              return (
                <div key={demoName} className={`p-4 rounded-md ${demoResult.success ? 'bg-green-900 border border-green-700' : 'bg-red-900 border border-red-700'}`}>
                  <h3 className="font-bold text-white mb-2">
                    {demoResult.success ? "✅" : "❌"} {demoName.charAt(0).toUpperCase() + demoName.slice(1)} Demo
                  </h3>
                  {demoResult.error && <p className="text-red-300 text-sm">{demoResult.error}</p>}
                  {demoResult.roastCount && <p className="text-gray-300 text-sm">Roasted {demoResult.roastCount} profiles</p>}
                  {demoResult.imageUri && <p className="text-gray-300 text-sm">Image: {demoResult.imageUri}</p>}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}