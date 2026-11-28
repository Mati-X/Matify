import { FastifyReply, FastifyRequest } from "fastify";

export async function requireAdmin(req: FastifyRequest, res: FastifyReply) {
    try {
        await req.jwtVerify();
    } catch {
        return res.status(401).send({ error: "Authentication required" });
    }

    const role = (req.user as { role?: string } | undefined)?.role;
    if (role !== "admin") {
        return res.status(403).send({ error: "Admin access required" });
    }
}
