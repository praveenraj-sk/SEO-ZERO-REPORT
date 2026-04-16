import { Response } from 'express';
import { SseEvent } from '../types';
import { createModuleLogger } from '../config/logger';

const log = createModuleLogger('SSE');

class SseService {
  private connections: Map<string, Response> = new Map();
  private buffers: Map<string, { events: string[]; closed: boolean }> = new Map();

  /**
   * Register a new SSE connection for a pipeline run.
   */
  register(runId: string, res: Response): void {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('\n');

    // Replay any buffered events emitted before client connected
    const buffer = this.buffers.get(runId);
    if (buffer) {
      for (const data of buffer.events) {
        res.write(`data: ${data}\n\n`);
      }
      if (buffer.closed) {
        res.end();
        this.buffers.delete(runId);
        log.info(`Client connected for run ${runId} (replayed ${buffer.events.length} buffered events, already closed)`);
        return;
      }
      this.buffers.delete(runId);
      log.info(`Client connected for run ${runId} (replayed ${buffer.events.length} buffered events)`);
    } else {
      log.info(`Client connected for run ${runId}`);
    }

    this.connections.set(runId, res);

    res.on('close', () => {
      this.connections.delete(runId);
      log.info(`Client disconnected for run ${runId}`);
    });
  }

  /**
   * Send an event to the connected client (or buffer if not yet connected).
   */
  emit(runId: string, event: SseEvent): void {
    const res = this.connections.get(runId);
    const data = JSON.stringify(event);

    if (res) {
      res.write(`data: ${data}\n\n`);
    } else {
      // Buffer event until client connects
      if (!this.buffers.has(runId)) {
        this.buffers.set(runId, { events: [], closed: false });
      }
      this.buffers.get(runId)!.events.push(data);
    }
  }

  /**
   * Close the SSE connection for a run.
   */
  close(runId: string): void {
    const res = this.connections.get(runId);
    if (res) {
      res.end();
      this.connections.delete(runId);
    } else {
      // Mark buffer as closed so client gets closed when it connects
      const buffer = this.buffers.get(runId);
      if (buffer) buffer.closed = true;
    }
  }

  /**
   * Check if a run has an active SSE connection.
   */
  hasConnection(runId: string): boolean {
    return this.connections.has(runId);
  }
}

export const sseService = new SseService();
