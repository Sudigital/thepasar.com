export class Worker {
  constructor() {
    throw new Error("node:worker_threads is not available in the browser");
  }
}

export const parentPort = null;
export const workerData = null;
export const isMainThread = true;
export const threadId = 0;

export default {
  Worker,
  parentPort,
  workerData,
  isMainThread,
  threadId,
};
