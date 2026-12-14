import { useEffect, useState, type ReactNode } from "react";
import { Route, Routes } from "react-router-dom";
import { Shell } from "./components/Shell";
import { HomePage } from "./pages/HomePage";
import { DistrictPage } from "./pages/DistrictPage";
import { ComplexPage } from "./pages/ComplexPage";
import { ComplexViewPage } from "./pages/ComplexViewPage";
import { CalculatorPage } from "./pages/CalculatorPage";
import { MatchPage } from "./pages/MatchPage";
import { EditorPage } from "./pages/EditorPage";
import { SettingsPage } from "./pages/SettingsPage";
import { TrainingPage } from "./pages/TrainingPage";

export default function App() {
  return (
    <RealtyGate>
    <Routes>
      <Route element={<Shell />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/districts/:id" element={<DistrictPage />} />
        <Route path="/complexes/:id" element={<ComplexViewPage />} />
        <Route path="/complexes/:id/edit" element={<ComplexPage />} />
        <Route path="/calculator" element={<CalculatorPage />} />
        <Route path="/match" element={<MatchPage />} />
        <Route path="/training" element={<TrainingPage />} />
        <Route path="/editor" element={<EditorPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
    </Routes>
    </RealtyGate>
  );
}

function RealtyGate({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(typeof window !== "undefined" && !!window.realty);
  useEffect(() => {
    if (!ready) {
      const timer = window.setInterval(() => {
        if (window.realty) setReady(true);
      }, 40);
      return () => window.clearInterval(timer);
    }
    window.realty.settings().then((result) => {
      if (result.ok && result.data?.theme) document.documentElement.dataset.theme = result.data.theme;
    });
  }, [ready]);
  if (!ready) return <div className="p-10 text-sm text-muted">Открываю локальную базу…</div>;
  return children;
}
