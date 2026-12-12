import { createApp } from "./app.js";

const PORT: number = 4000;

createApp().listen(PORT, () => {
  console.log(`Game server running on port ${PORT}`);
});
