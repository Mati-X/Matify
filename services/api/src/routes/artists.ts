import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { eq } from "drizzle-orm";
import { db } from "../db/index";
import { artists } from "../db/schema";
import { s3client } from "../lib/s3";
import { requireAdmin } from "../utils/requireAdmin";

async function uploadImageForArtist(artistName: string, req: FastifyRequest, res: FastifyReply) {
    const trimmed = artistName.trim();
    if (!trimmed) {
        return res.status(400).send({ error: "Artist name is required" });
    }

    const data = await req.file();
    if (!data) {
        return res.status(400).send({ error: "No image file provided" });
    }

    const safeName = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "artist";
    const key = `artists/admin-${safeName}-${Date.now()}-${data.filename}`;
    await s3client.send(
        new PutObjectCommand({
            Bucket: "tracks",
            Key: key,
            Body: await data.toBuffer(),
            ContentType: data.mimetype,
        })
    );

    const imageUrl = `/storage/tracks/${key}`;
    const [artist] = await db
        .insert(artists)
        .values({ name: trimmed, imageUrl })
        .onConflictDoUpdate({
            target: artists.name,
            set: { imageUrl },
        })
        .returning();

    return res.status(200).send({ artist, imageUrl });
}

export async function artistsRoutes(app: FastifyInstance) {
    app.get("/", async (_req, res) => {
        const list = await db.select().from(artists);
        return res.status(200).send({ artists: list });
    });

    app.get("/profile", async (req, res) => {
        const { name } = req.query as { name?: string };
        if (!name) {
            return res.status(400).send({ error: "Artist name is required" });
        }
        const [artist] = await db.select().from(artists).where(eq(artists.name, name));
        return res.status(200).send({ artist: artist ?? null });
    });

    app.post("/image", { preHandler: requireAdmin }, async (req, res) => {
        const { name } = req.query as { name?: string };
        return uploadImageForArtist(name ?? "", req, res);
    });

    app.get("/:name", async (req, res) => {
        const { name } = req.params as { name: string };
        const decodedName = decodeURIComponent(name);
        const [artist] = await db.select().from(artists).where(eq(artists.name, decodedName));
        return res.status(200).send({ artist: artist ?? null });
    });

    app.post("/:name/image", { preHandler: requireAdmin }, async (req, res) => {
        const { name } = req.params as { name: string };
        return uploadImageForArtist(decodeURIComponent(name), req, res);
    });
}
