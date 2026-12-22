# Twiggy Genie — AI Food Discovery Assistant

An AI-first food discovery web app covering **120 restaurants across 6 Indian cities** (Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune) with strict dietary filtering, allergen safety, and prompt-injection defense.

## Architecture

```mermaid
flowchart LR
  U[User Query] --> S[Input Guardrails\nmax 400 chars]
  S --> G[Gemini 3.5 Flash-Lite\n1x retry + 8s timeout]
  G --> Z[Strict Schema Sanitization\ncity / cuisine / allergens / price]
  S --> F[Deterministic Fallback\nregex & keyword rules]
  Z --> D[Defense-in-Depth Filter\nallergen & dietary enforcement]
  F --> D
  D --> R[Top 5 Ranked Dishes]