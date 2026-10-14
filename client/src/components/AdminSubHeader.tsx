import type { AdminSubHeadingProp } from "@/types"
import { ArrowLeft } from "lucide-react"
import { Link } from "react-router-dom"


export default function AdminSubHeader({ showBack = true, to, heading, subh }: AdminSubHeadingProp) {
    return (
        <div className="min-h-20 border-b bg-white py-3 px-4 lg:px-8 flex gap-3 lg:gap-4 items-center">
            {
                showBack && (
                    <Link to={to} aria-label="Back to previous page" className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border bg-white hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                        <ArrowLeft className="text-maroon w-4 h-4 lg:w-6 lg:h-6" />
                    </Link>
                )
            }

            <div className="flex items-center justify-between w-full">
                <div className="-space-y-1 flex-1">
                    <h1 className="text-xl font-semibold tracking-tight text-foreground lg:text-2xl mb-0.5 lg:mb-0">{heading}</h1>
                    <p className="text-sm text-muted-foreground">
                        {subh}
                    </p>
                </div>
            </div>
        </div>
    )
}

