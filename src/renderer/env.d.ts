import type { MediaFlowApi } from '../shared/types';

declare global {
  interface Window { mediaflow: MediaFlowApi; }
}

export {};
