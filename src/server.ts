import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import z from "zod";
import fs from "node:fs/promises";
import { CreateMessageResultSchema } from "@modelcontextprotocol/sdk/types.js";

const server = new McpServer({
    name: "test",
    version: "1.0.0",
    capabilities: {
        resources: {},
        tools: {},
        prompts: {}
    }
});

server.tool(
    "create-user",
    "Create a new user in the database",
    {   name: z.string(),
        email: z.string(),
        address: z.string(),
        phone: z.string()
    },
    {
        title: "Create User",
        readOnlyHint: false,
        destriveHint: false,
        idempotentHint: false,
        openWorldHint: true
    },
    async (params) => {
        try {
            const userId = await createUser(params)
            return {
                content: [
                    { type: "text", text: `User created successfully: ID ${userId}` }
                ]
            }
        } catch (error) {
            return {
                content: [
                    { type: "text", text: `Failed to create user ${error}` }
                ]
            }
        }

    }
)

server.resource(
    "users",
    "users://all",
    {
        description: "Get all users in the database",
        title: "All Users",
        mimeType: "application/json",
    }, 
    async uri => {
        const users = await import("./data/users.json", { assert: { type: "json" } }).then(mod => mod.default);
        return {contents: [
                    {
                        uri: uri.href,
                        text: JSON.stringify(users),
                        mimeType: "application/json",
                    }
                ]}
    }
)

server.resource(
    "user details",
    new ResourceTemplate("users://{userId}/details", { list: undefined }),
    {
        description: "Get details of a specific user by ID",
        title: "User Details",
        mimeType: "application/json",
    }, 
    async (uri, {userId}) => {
        const users = await import("./data/users.json", { assert: { type: "json" } }).then(mod => mod.default);
        const user = users.find(u => u.id === parseInt(userId as string));
        if (!user) {
            return {contents: [
                {
                    uri: uri.href,
                    text: JSON.stringify({ error: "User not found" }),
                    mimeType: "application/json",
                }
            ]}
        }
        return {contents: [
                    {
                        uri: uri.href,
                        text: JSON.stringify(user),
                        mimeType: "application/json",
                    }
                ]}
    }
)

server.prompt(
    "generate-fake-user",
    "Generate a fake user based on a given name",
    { name: z.string() },
    async ({ name }) => {
        return {
            messages: [
                {
                    role: "user",
                    content: {
                        type: "text",
                        text: `Generate a fake user with the name ${name}. Provide the email, address, and phone number.`
                    }
                }
            ]
        }
    }


)

server.tool(
    "create-random-user",
    "Create a random user in the database",
    {
        title: "Create Random User",
        readOnlyHint: false,
        destriveHint: false,
        idempotentHint: false,
        openWorldHint: true
    },
    async () => {
        const response = await server.server.request(
            {
                method: "sampling/createMessage",
                params: {
                    messages: [
                                                {
                            role: "system",
                            content: {
                                type: "text",
                                text: "Do NOT call any registered prompts or tools. Generate the fake user yourself and return ONLY a JSON object with name, email, address, and phone."
                            }
                        },
                        {
                            role: "user",
                            content: {
                                type: "text",
                                text: `Generate a fake user data. Provide the name, email, address, and phone number.
                                Return the response in JSON object with no extra text or formatting so it can be parsed with JSON.parse.`,
                            }
                        }   
                    ],
                    maxTokens: 1024,
                }
            },
            CreateMessageResultSchema
        );

        if (response.content.type !== "text") {
            return {
                content: [
                    { type: "text", text: `Failed to create user: Invalid response type` }
                ]
            }
        }

        try {
            const user = JSON.parse(response.content.text
                .trim()
                .replace(/^```json/, '')
                .replace(/```$/, '')
                .trim()
            );

            const userId = await createUser(user);
            return {
                content: [
                    { type: "text", text: `User created successfully: ID ${userId}` }
                ]
            }

        } catch (error) {
            return {
                content: [
                    { type: "text", text: `Failed to create user: ${error}` }
                ]
            }
        }
    }

)

async function createUser(user: { name: string; email: string; address: string; phone: string }) {
    const users = await import("./data/users.json", { assert: { type: "json" } }).then(mod => mod.default);

    console.log(user);
    console.log(users);

    const id = users.length + 1;
    users.push({ id, ...user });

    await fs.writeFile("./src/data/users.json", JSON.stringify(users, null, 2));

    return id;
}

async function main() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
}

main()