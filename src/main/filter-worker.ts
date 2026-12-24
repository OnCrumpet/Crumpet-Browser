// Reads filter lists on a thread of its own, for readAside in adblock.ts: the
// text comes in as the thread starts, the prepared filters go back, and it ends.
import { parentPort, workerData } from 'node:worker_threads';
import { FilterSet } from './adblock';

parentPort?.postMessage(FilterSet.parse(workerData as string).save());
