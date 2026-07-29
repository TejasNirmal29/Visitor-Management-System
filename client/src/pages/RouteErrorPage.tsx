import { Link, isRouteErrorResponse, useRouteError } from "react-router-dom";
import { getPublicAssetUrl } from "@/lib/utils/helperFunctions";

export default function RouteErrorPage() {
  const error = useRouteError();
  const isNotFound = isRouteErrorResponse(error) && error.status === 404;

  return (
    <main className="min-h-screen flex items-center justify-center bg-muted/30 px-4">
      <div className="w-full max-w-md rounded-2xl border bg-white p-6 text-center shadow-xl">
        <img
          src={getPublicAssetUrl("/iravya-logo.png")}
          alt="Iravya"
          width={120}
          className="mx-auto mb-4"
        />
        <p className="text-4xl font-bold text-maroon">
          {isNotFound ? "404" : "Oops!"}
        </p>
        <h1 className="mt-2 text-lg font-semibold text-gray-900">
          {isNotFound ? "Page not found" : "Something went wrong"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {isNotFound
            ? "The page you’re looking for doesn’t exist."
            : "We couldn’t display this page. Please try again."}
        </p>
        <div className="mt-5 flex justify-center gap-3">
          {!isNotFound && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-md bg-maroon px-4 py-2 text-sm font-medium text-white"
            >
              Try again
            </button>
          )}
          <Link
            to="/"
            className="rounded-md border px-4 py-2 text-sm font-medium text-maroon"
          >
            Go home
          </Link>
        </div>
      </div>
    </main>
  );
}
