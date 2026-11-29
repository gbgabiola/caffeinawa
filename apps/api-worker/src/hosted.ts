// Isolated deployment only. Provider results are synthetic; this module never calls PayMongo.
import { createApp } from "./index";
import type { Provider } from "./commerce";
export const syntheticProvider: Provider = {
  async create(body) {
    const request = JSON.parse(body);
    if (
      request.items?.some(
        (item: { name: string }) => item.name === "LAB_TIMEOUT",
      )
    )
      throw new Error("Synthetic ambiguous timeout");
    return {
      id: "cs_lab_" + request.orderId,
      url: "https://checkout.example.test/" + request.orderId,
    };
  },
  async retrieve(sessionId) {
    return {
      id: sessionId,
      orderId: sessionId.replace(/^cs_lab_/, ""),
      amount: "0.30",
      currency: "PHP",
      state: "unpaid",
      active: true,
      url: "https://checkout.example.test/" + sessionId,
    };
  },
};
export default createApp(syntheticProvider, true);
