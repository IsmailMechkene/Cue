import { AppShell } from "./components/layout/AppShell";
import { HomePage } from "./pages/HomePage";
import "./styles/globals.css";
import "./styles/glass.css";
import "./styles/animations.css";

function App() {
  return (
    <AppShell>
      <HomePage />
    </AppShell>
  );
}

export default App;
