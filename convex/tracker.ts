import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

const cleanName = (title: string) => {
    if (!title) return 'Unknown Project';
    let name = title.replace(/^Webflow - /i, '').replace(/ - Webflow$/i, '').trim();
    const suffixes = [
        ' - Settings', ' - Publishing', ' - Custom code',
        ' - Editor', ' - Designer', ' - Dashboard', ' - Overview'
    ];
    for (const suffix of suffixes) {
        if (name.endsWith(suffix)) {
            name = name.slice(0, -suffix.length);
            break;
        }
    }
    return name.trim();
};

const runMerge = async (ctx: any, userId: string) => {
    const projects = await ctx.db
        .query("projects")
        .withIndex("by_userId", (q: any) => q.eq("userId", userId))
        .collect();

    const grouped: Record<string, any[]> = {};
    for (const p of projects) {
        const cleaned = cleanName(p.name);
        if (!grouped[cleaned]) grouped[cleaned] = [];
        grouped[cleaned].push(p);
    }

    let mergedCount = 0;
    let deletedSitesCount = 0;

    for (const [name, projs] of Object.entries(grouped)) {
        // Special case: Remove all entries with title "Sites"
        if (name === "Sites") {
            for (const proj of projs) {
                const logs = await ctx.db
                    .query("timeLogs")
                    .withIndex("by_projectId", (q: any) => q.eq("projectId", proj._id))
                    .collect();
                for (const log of logs) {
                    await ctx.db.delete(log._id);
                }
                await ctx.db.delete(proj._id);
                deletedSitesCount++;
            }
            continue;
        }

        if (projs.length <= 1) continue;

        // Pick the primary project
        // Prefer one that doesn't have a 'fallback-' siteId hash if possible
        const primary = projs.find(p => !p.siteId.startsWith('fallback-')) || projs[0];

        for (const other of projs) {
            if (other._id === primary._id) continue;

            // Move all logs from 'other' to 'primary'
            const logs = await ctx.db
                .query("timeLogs")
                .withIndex("by_projectId", (q: any) => q.eq("projectId", other._id))
                .collect();

            for (const log of logs) {
                await ctx.db.patch(log._id, { projectId: primary._id });
            }

            // Delete the redundant project
            await ctx.db.delete(other._id);
            mergedCount++;
        }

        // Ensure primary project has the cleaned name
        if (primary.name !== name) {
            await ctx.db.patch(primary._id, { name });
        }
    }

    return { mergedCount, deletedSitesCount };
};

export const syncTime = mutation({
    args: {
        siteId: v.string(),
        projectName: v.string(),
        durationMs: v.number(),
        userId: v.string(),
    },
    handler: async (ctx, args) => {
        // 1. Find or create project
        let project = await ctx.db
            .query("projects")
            .withIndex("by_siteId", (q) => q.eq("siteId", args.siteId))
            .first();

        if (!project) {
            const projectId = await ctx.db.insert("projects", {
                siteId: args.siteId,
                name: args.projectName,
                userId: args.userId,
            });
            project = await ctx.db.get(projectId);
        } else if (project.name !== args.projectName) {
            // Update name if changed
            await ctx.db.patch(project._id, { name: args.projectName });
        }

        if (!project) throw new Error("Failed to create/find project");

        // 2. Log time
        await ctx.db.insert("timeLogs", {
            projectId: project._id,
            durationMs: args.durationMs,
            timestamp: Date.now(),
            userId: args.userId,
        });

        // 3. Automate Merge
        await runMerge(ctx, args.userId);
    },
});

export const getProjectStats = query({
    args: { userId: v.string() },
    handler: async (ctx, args) => {
        const logs = await ctx.db
            .query("timeLogs")
            .withIndex("by_userId", (q) => q.eq("userId", args.userId))
            .collect();

        const stats: Record<string, { duration: number; name: string }> = {};

        for (const log of logs) {
            const project = await ctx.db.get(log.projectId);
            if (project) {
                if (!stats[project.siteId]) {
                    stats[project.siteId] = { duration: 0, name: project.name };
                }
                stats[project.siteId].duration += log.durationMs;
            }
        }

        return stats;
    },
});

export const mergeProjects = mutation({
    args: { userId: v.string() },
    handler: async (ctx, args) => {
        return await runMerge(ctx, args.userId);
    },
});

export const getDailyBreakdown = query({
    args: { userId: v.string() },
    handler: async (ctx, args) => {
        const logs = await ctx.db
            .query("timeLogs")
            .withIndex("by_userId", (q) => q.eq("userId", args.userId))
            .collect();

        // Group by day and project
        const dailyStats: Record<string, Record<string, { duration: number; name: string }>> = {};

        for (const log of logs) {
            const project = await ctx.db.get(log.projectId);
            if (project) {
                // Get date string in YYYY-MM-DD format (UTC)
                const date = new Date(log.timestamp);
                const dateKey = date.toISOString().split('T')[0];

                if (!dailyStats[dateKey]) {
                    dailyStats[dateKey] = {};
                }

                if (!dailyStats[dateKey][project.siteId]) {
                    dailyStats[dateKey][project.siteId] = { duration: 0, name: project.name };
                }

                dailyStats[dateKey][project.siteId].duration += log.durationMs;
            }
        }

        return dailyStats;
    },
});
