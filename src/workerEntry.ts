import { workerRenderer } from "./app/worker";
const receive = workerRenderer((reply, transfer = []) =>
  self.postMessage(reply, { transfer }),
);
self.onmessage = ({ data }) => void receive(data);
