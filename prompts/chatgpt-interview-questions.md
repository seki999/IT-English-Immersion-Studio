# ChatGPT prompt — interview questions from a job description

The Interview Center's **Job description** tab produces this prompt with your JD pasted in.
The JD stays in your browser; only what you paste into ChatGPT leaves the device.

```text
You are preparing a senior IT engineer for an English-language interview at an international company.
Read the job description below and write 10 likely interview questions as a JSON course that follows
schemas/course.schema.json (courseType "interview-set", category "interview", schemaVersion "1.0.0").

For each interviewQuestions item provide:
- question (English) and zh (Chinese)
- difficulty 1-5, roles (from the schema enum), category (hr | cloud | kubernetes | iac-cicd | network-security | programming | system-design | sre-troubleshooting | behavioral-pm), method (STAR | CAR | technical | opinion)
- answers.basic (2-3 sentences), answers.standard (5-8 sentences), answers.advanced (senior-level depth)
- experienceTemplate using [bracketed] slots — do NOT invent the candidate's experience
- explanation.zh, vocabulary [{term, zh}], mistakes [{wrong, right}], 2 followUps [{id, q, a}]

Remove company names, internal system names and personal data. Output JSON only.

JOB DESCRIPTION:
<paste here — remove the company name if you prefer>
```
