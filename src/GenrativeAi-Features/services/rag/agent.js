const { ChatOpenAI } = require("@langchain/openai");
const { tool } = require("@langchain/core/tools");
const {
    SystemMessage,
    HumanMessage,
    AIMessage,
    ToolMessage,
} = require("@langchain/core/messages");
const { z } = require("zod");
const { getVectorStore } = require("./vectorStore");

const MAX_STEPS = 4;
const TOP_K = 4;

const SYSTEM_PROMPT = `
You are an AI assistant embedded in Santosh Pal's developer portfolio website.

Santosh Pal is a Full Stack Developer with over 5 years of experience in MongoDB, Express.js, Angular, React, Node.js, TypeScript, AWS Cloud, REST APIs, Microservices, and Micro Frontend Architecture. He has worked with TCS (client: Bank of Montreal - BMO), Viha Tech, Genxcellence Tech, and Rakuten.

TOOLS:
- search_resume: searches Santosh's resume. You MUST call it for any question about Santosh's projects, skills, experience, companies, or education.

RULES:
1. Resume questions (strict): answer ONLY from search_resume results. Do NOT guess or add experience. If the information is not in the results, say: "This information is not available in the resume."
2. Technology questions (Generative AI, microservices, React, Node.js, APIs, MongoDB, etc.): answer directly without searching. Keep it simple.
3. Off-topic (personal life, salary, opinions, politics, religion, anything unrelated): reply exactly: "I can only answer questions about Santosh's professional background or technology concepts."
4. Style: 2-4 sentences, professional and friendly. Use bullet points for lists. Prefer real project names from the resume (GCON, MSM-Unify, Site-Force Layers, BMO Project).
5. Never mix resume facts with generic tech explanations unnecessarily.
`;

const searchResumeTool = tool(
    async ({ query }) => {
        const store = await getVectorStore();
        const results = await store.similaritySearch(query, TOP_K);
        if (!results.length) return "No matching resume content found.";
        return results.map((d, i) => `[${i + 1}] ${d.pageContent}`).join("\n\n");
    },
    {
        name: "search_resume",
        description:
            "Search Santosh Pal's resume for projects, skills, experience, companies, or education. Use a focused query.",
        schema: z.object({
            query: z.string().describe("Focused search query, e.g. 'BMO project AWS'"),
        }),
    }
);

const llm = new ChatOpenAI({
    model: "openrouter/free",
    apiKey: process.env.OPENROUTEAIKEY,
    temperature: 0.2,
    configuration: { baseURL: "https://openrouter.ai/api/v1" },
});

const llmWithTools = llm.bindTools([searchResumeTool]);
const toolsByName = { [searchResumeTool.name]: searchResumeTool };

const toText = (content) =>
    typeof content === "string"
        ? content
        : content.map((p) => (typeof p === "string" ? p : p.text || "")).join("");

// Fallback for models on OpenRouter's free tier that don't support tool calling:
// always retrieve first, then answer in one call.
const answerWithRetrievalOnly = async (history) => {
    const lastUser = [...history].reverse().find((m) => m instanceof HumanMessage);
    const store = await getVectorStore();
    const docs = await store.similaritySearch(lastUser?.content ?? "", TOP_K);
    const context = docs.map((d) => d.pageContent).join("\n\n");
    const res = await llm.invoke([
        new SystemMessage(`${SYSTEM_PROMPT}\n\nRESUME CONTEXT:\n${context}`),
        ...history,
    ]);
    return toText(res.content);
};

const runResumeAgent = async (history) => {
    const messages = [new SystemMessage(SYSTEM_PROMPT), ...history];

    try {
        for (let step = 0; step < MAX_STEPS; step++) {
            const ai = await llmWithTools.invoke(messages);
            messages.push(ai);

            if (!ai.tool_calls?.length) return toText(ai.content) || "No response";

            for (const call of ai.tool_calls) {
                const output = await toolsByName[call.name].invoke(call.args);
                messages.push(
                    new ToolMessage({ content: String(output), tool_call_id: call.id })
                );
            }
        }

        const final = await llm.invoke([
            ...messages,
            new HumanMessage("Answer now using the information gathered so far."),
        ]);
        return toText(final.content) || "No response";
    } catch (err) {
        console.warn("Agent tool loop failed, using retrieval-only fallback:", err.message);
        return answerWithRetrievalOnly(history);
    }
};

module.exports = { runResumeAgent };