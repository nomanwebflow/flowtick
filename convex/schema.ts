import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
    projects: defineTable({
        siteId: v.string(),
        name: v.string(),
        userId: v.string(),
    }).index("by_siteId", ["siteId"]).index("by_userId", ["userId"]),

    timeLogs: defineTable({
        projectId: v.id("projects"),
        durationMs: v.number(),
        timestamp: v.number(),
        userId: v.string(),
    }).index("by_userId", ["userId"]).index("by_projectId", ["projectId"]),
});
