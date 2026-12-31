import { toneShare, type Pixels } from "./ton";

self.onmessage = (e: MessageEvent<[Pixels, Pixels, number]>) => self.postMessage(toneShare(...e.data));
