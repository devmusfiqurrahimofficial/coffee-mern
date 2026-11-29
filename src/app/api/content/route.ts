import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { getAllContent } from "@/services/content";

export const GET = route(async () => NextResponse.json(await getAllContent()));
