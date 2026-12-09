import { NavLink, Route, Routes } from 'react-router-dom';
import Dashboard from './pages/Dashboard';
import ReviewDetail from './pages/ReviewDetail';
import History from './pages/History';

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-md px-3 py-2 text-sm font-medium transition ${isActive
        ? 'bg-indigo-50 text-indigo-700'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

export default function App() {
    return (
        <div className="min-h-screen bg-slate-50">
            {/* Navigation bar */}
            <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/80 backdrop-blur">
                <nav className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
                    <NavLink to="/" className="flex items-center gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
                            AI
                        </span>
                        <span className="text-base font-semibold text-slate-800">
                            PR Code Reviewer
                        </span>
                    </NavLink>

                    <div className="flex items-center gap-1">
                        <NavLink to="/" end className={navLinkClass}>
                            Dashboard
                        </NavLink>
                        <NavLink to="/history" className={navLinkClass}>
                            History
                        </NavLink>
                    </div>
                </nav>
            </header>

            <main>
                <Routes>
                    <Route path="/" element={<Dashboard />} />
                    <Route path="/review/:sessionId" element={<ReviewDetail />} />
                    <Route path="/history" element={<History />} />
                    <Route path="*" element={<NotFound />} />
                </Routes>
            </main>
        </div>
    );
}

function NotFound() {
    return (
        <div className="mx-auto max-w-4xl px-4 py-16 text-center">
            <p className="text-5xl font-bold text-slate-300">404</p>
            <p className="mt-3 text-sm text-slate-500">Page not found.</p>
        </div>
    );
}
