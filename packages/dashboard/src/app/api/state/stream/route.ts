/**
 * State Stream API Route
 *
 * T048: GET /api/state/stream - Server-Sent Events for real-time state updates
 */

import { getStateWatcher, type StateChangeEvent, type WorkflowChangeEvent } from '@/lib/state-watcher';

/**
 * GET /api/state/stream
 * Server-Sent Events stream for real-time state updates.
 */
export async function GET() {
  const encoder = new TextEncoder();
  const watcher = getStateWatcher();

  // Create a readable stream
  const stream = new ReadableStream({
    async start(controller) {
      // Start the watcher if not already started
      try {
        await watcher.start();
      } catch {
        // Watcher may already be running
      }

      // Send initial state
      const initialState = watcher.getState();
      if (initialState) {
        const event = formatSSE('state', { state: initialState });
        controller.enqueue(encoder.encode(event));
      }

      // Listen for changes
      const handleChange = (event: StateChangeEvent) => {
        const sseEvent = formatSSE('state', { state: event.state });
        controller.enqueue(encoder.encode(sseEvent));
      };

      const handleWorkflow = (event: WorkflowChangeEvent) => {
        const sseEvent = formatSSE('workflow', {
          workflowId: event.workflowId,
          previousStatus: event.previousStatus,
          newStatus: event.newStatus,
        });
        controller.enqueue(encoder.encode(sseEvent));
      };

      const handleError = (error: Error) => {
        const sseEvent = formatSSE('error', { message: error.message });
        controller.enqueue(encoder.encode(sseEvent));
      };

      watcher.on('change', handleChange);
      watcher.on('workflow', handleWorkflow);
      watcher.on('error', handleError);

      // Send heartbeat every 30 seconds to keep connection alive
      const heartbeatInterval = setInterval(() => {
        const heartbeat = formatSSE('heartbeat', { timestamp: new Date().toISOString() });
        controller.enqueue(encoder.encode(heartbeat));
      }, 30000);

      // Cleanup when stream is closed
      const cleanup = () => {
        clearInterval(heartbeatInterval);
        watcher.off('change', handleChange);
        watcher.off('workflow', handleWorkflow);
        watcher.off('error', handleError);
      };

      // Handle abort signal
      // Note: In Next.js 15, we rely on the runtime to handle cleanup
      // The cleanup function is attached for when the stream closes
      controller.close = () => {
        cleanup();
      };
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}

/**
 * Format data as Server-Sent Event.
 */
function formatSSE(event: string, data: Record<string, unknown>): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}
