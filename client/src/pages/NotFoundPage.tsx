import { Link } from "react-router-dom";
import { getPublicAssetUrl } from "@/lib/utils/helperFunctions";

export default function NotFoundPage() {
  return (
    <div
      className="min-h-screen flex items-center justify-center px-4"
      style={{
        background:
          "radial-gradient(circle at 50% 0%, var(--color-maroon) 0%, var(--color-maroon-dark) 100%)",
      }}
    >
      <div className="w-full max-w-md rounded-2xl bg-white border shadow-xl p-6 text-center space-y-2">
        <img
          src={getPublicAssetUrl("/iravya-logo.png")}
          alt="Iravya"
          width={120}
          className="mx-auto"
        />
        <p className="text-4xl font-bold text-maroon">404</p>
        <h1 className="text-lg font-semibold text-gray-900">Page not found</h1>
        <p className="text-sm text-muted-foreground">
          The page you’re looking for doesn’t exist 
          {/* or the organization link is
          invalid. */}
        </p>
        <Link
          to="/"
          className="inline-flex text-sm font-medium text-maroon underline underline-offset-2"
        >
          Back to sign in
        </Link>
      </div>
    </div>
  );
}
