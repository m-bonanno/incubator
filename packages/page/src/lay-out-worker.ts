import { layOut } from './lay-out.ts';

self.onmessage = ({ data }: MessageEvent<string>) => {
  self.postMessage(layOut(data));
};
