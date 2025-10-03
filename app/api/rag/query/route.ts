import { type NextRequest, NextResponse } from "next/server"

export const runtime = "nodejs"

const RAG_SERVER_URL = process.env.RAG_SERVER_URL ?? "http://127.0.0.1:8000"

export async function POST(request: NextRequest) {
  try {
    // Handle both JSON and FormData
    let query = {}
    let searchType = "mmr"
    let k = 5
    
    if (request.headers.get("content-type")?.includes("multipart/form-data")) {
      const formData = await request.formData()
      const text = formData.get("text")
      const file = formData.get("file") as File | null
      const targetModality = formData.get("targetModality")
      
      if (text) {
        query = { ...query, text }
      }
      
      if (file) {
        if (file.type.startsWith("image/")) {
          const arrayBuffer = await file.arrayBuffer()
          query = { ...query, image: new Uint8Array(arrayBuffer) }
        } else if (file.type.startsWith("audio/")) {
          const arrayBuffer = await file.arrayBuffer()
          query = { ...query, audio: new Uint8Array(arrayBuffer) }
        } else {
          // For documents, use the ingest endpoint
          const formData = new FormData()
          formData.append("file", file)
          await fetch(`${RAG_SERVER_URL}/ingest`, {
            method: "POST",
            body: formData,
          })
        }
      }
      
      if (targetModality) {
        query = { ...query, targetModality }
      }
    } else {
      const body = await request.json()
      query = body.query
      searchType = body.searchType ?? searchType
      k = body.k ?? k
    }

    const backendResponse = await fetch(`${RAG_SERVER_URL}/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, searchType, k }),
    })

    if (!backendResponse.ok) {
      const errorPayload = await backendResponse.json().catch(() => ({}))
      throw new Error(errorPayload.error ?? "Failed to retrieve results")
    }

    const result = await backendResponse.json()

    return NextResponse.json({
      success: true,
      results: result.results,
      totalResults: result.results?.length ?? 0,
      searchType,
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    console.error("Query error:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to process query" },
      { status: 500 },
    )
  }
}
