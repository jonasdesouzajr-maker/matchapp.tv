# Jonas Voice Policy — always male and calm

This is a standing, user-approved requirement for MatchApp Ai and shared Jonas voice features, adopted December 8, 2026.

* **Male voice only:** adult, unmistakably masculine and mid-low/baritone. Never select a female or ambiguous voice, including during errors or fallback.
* **Calm delivery only:** soft-spoken, warm, reassuring, unhurried, clear, never shouted, overly energetic, shrill, or robotic.
* **Voice identity:** OpenAI Cedar first when available; Google Charon as an approved male backup; ElevenLabs George (fixed male premade voice) as an authorized backup.
* **No caller override:** client-supplied voice names, configuration, or user profile must not switch to a different voice.
* **Privacy and fidelity:** private text and API keys stay server-side; spoken output must reproduce the supplied words without translation or additional phrases.
* **Release rule:** voice-provider migrations are tested without replacing the working voice; promote only after live voice and language checks pass. Fail silently/text-only rather than returning an unapproved voice.

If a provider cannot meet these constraints, do not use it. Re-review all replacements and new languages against the same rule.
