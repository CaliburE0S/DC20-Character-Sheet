// Dev harness: preview the natural 20 / natural 1 effects (yarn dev, /dev/crit-test.html)
import { useState } from "react";
import ReactDOM from "react-dom/client";
import { CriticalEffect } from "../src/effects/CriticalEffect";
import { DiceRoll } from "../src/types/DiceRoll";

function App() {
  const [state, setState] = useState<{ roll: DiceRoll; values: Record<string, number> } | null>(null);
  const fire = (value: number) => {
    const id = Math.random().toString(36).slice(2);
    setState({ roll: { dice: [{ id, type: "D20", style: "GALAXY" }] }, values: { [id]: value } });
  };
  return (
    <div>
      <button id="crit" onClick={() => fire(20)}>Natural 20</button>
      <button id="fumble" onClick={() => fire(1)}>Natural 1</button>
      <div style={{ position: "relative", width: 300, height: 600, background: "#1b1716", marginTop: 8 }}>
        <CriticalEffect roll={state?.roll} values={state?.values} />
      </div>
    </div>
  );
}
ReactDOM.createRoot(document.getElementById("root")!).render(<App />);
