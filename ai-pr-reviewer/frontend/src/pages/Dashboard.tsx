import PrUrlInput from '../components/PrUrlInput';
import ReviewHistory from '../components/ReviewHistory';

export default function Dashboard() {
    return (
        <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
            {/* Hero */}
            <div className="mb-8 text-center">
                <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                    AI PR Code Reviewer
                </h1>
                <p className="mx-auto mt-3 max-w-xl text-sm text-slate-500 sm:text-base">
                    Paste a GitHub pull request URL to get an automated, multi-stage code
                    review covering bugs, security, breaking changes, requirements and
                    test coverage.
                </p>
            </div>

            {/* Input card */}
            <div className="mb-8 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <PrUrlInput />
            </div>

            {/* History */}
            <ReviewHistory pageSize={8} />
        </div>
    );
}
