import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Pipeline from './Pipeline'
import Reports from './reports'
import ReportDetail from './reportDetail'
import Resumes from './Resumes'
import ResumeEditor from './ResumeEditor'
import Profile from './Profile'
import CV from './CV'
import Usage from './Usage'
import Scan from './Scan'
import './index.css'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/"                    element={<Pipeline />}      />
        <Route path="/reports"             element={<Reports />}       />
        <Route path="/report/:id"          element={<ReportDetail />}  />
        <Route path="/resumes"             element={<Resumes />}       />
        <Route path="/resume/:filename"    element={<ResumeEditor />}  />
        <Route path="/profile"             element={<Profile />}       />
        <Route path="/cv"                  element={<CV />}            />
        <Route path="/usage"               element={<Usage />}         />
        <Route path="/scan"                element={<Scan />}          />
      </Routes>
    </BrowserRouter>
  )
}
