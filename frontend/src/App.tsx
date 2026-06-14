import { Routes, Route, BrowserRouter as Router } from 'react-router-dom'
import ScriptToVIdeo from './pages/ScriptToVIdeo'

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<ScriptToVIdeo />} />
      </Routes>
    </Router>
  )
}

export default App
