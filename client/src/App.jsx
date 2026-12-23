import { Route, Routes, Link } from "react-router-dom";
import Navbar from "./components/Navbar.jsx";
import Home from "./pages/Home.jsx";
import Translate from "./pages/Translate.jsx";
import Learn from "./pages/Learn.jsx";
import History from "./pages/History.jsx";
import Insights from "./pages/Insights.jsx";
import Login from "./pages/Login.jsx";

export default function App() {
  return (
    <>
      <Navbar />
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/translate" element={<Translate />} />
          <Route path="/learn" element={<Learn />} />
          <Route path="/history" element={<History />} />
          <Route path="/insights" element={<Insights />} />
          <Route path="/login" element={<Login />} />
          <Route path="*" element={<div className="container page empty"><h2>Page not found</h2><Link className="btn" to="/">Go home</Link></div>} />
        </Routes>
      </main>
      <footer className="footer"><div className="container row spread">
        <span>SignBridge - MERN + MediaPipe + scikit-learn</span><span>Video stays on your device.</span>
      </div></footer>
    </>
  );
}
