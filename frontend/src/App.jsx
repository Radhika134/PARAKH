import { BrowserRouter, Routes, Route } from 'react-router-dom'
import ErrorBoundary from './components/common/ErrorBoundary'
import OpeningAnimation from './components/common/OpeningAnimation'
import BackendStatusBanner from './components/common/BackendStatusBanner'

import LandingPage          from './pages/LandingPage'
import AnalyzePage          from './pages/AnalyzePage'
import QualityCheckPage     from './pages/QualityCheckPage'
import AnalyzingPage        from './pages/AnalyzingPage'
import ReportPage           from './pages/ReportPage'
import IngredientDetailPage from './pages/IngredientDetailPage'
import PersonalizationPage  from './pages/PersonalizationPage'
import HistoryPage          from './pages/HistoryPage'
import AuthPage             from './pages/AuthPage'
import AdminDashboardPage   from './pages/AdminDashboardPage'

/**
 * App — root router config for PARAKH.
 * All screens are registered here with top-level ErrorBoundary for recovery.
 */
function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <OpeningAnimation />
        <BackendStatusBanner />
        <Routes>
          <Route path="/"                  element={<LandingPage />} />
          <Route path="/analyze"           element={<AnalyzePage />} />
          <Route path="/quality-check"     element={<QualityCheckPage />} />
          <Route path="/analyzing"         element={<AnalyzingPage />} />
          <Route path="/report/:id"        element={<ReportPage />} />
          <Route path="/ingredient/:name"  element={<IngredientDetailPage />} />
          <Route path="/personalize"       element={<PersonalizationPage />} />
          <Route path="/history"           element={<HistoryPage />} />
          <Route path="/signin"            element={<AuthPage initialMode="signin" />} />
          <Route path="/signup"            element={<AuthPage initialMode="signup" />} />
          <Route path="/admin"             element={<AdminDashboardPage />} />
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  )
}

export default App
