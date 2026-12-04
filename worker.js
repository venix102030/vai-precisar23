
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization"
};

function response(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...cors,
      "Content-Type": "application/json; charset=utf-8"
    }
  });
}

async function columns(db, table) {
  const allowed = ["usuarios", "servicos", "vagas"];
  if (!allowed.includes(table)) throw new Error("Tabela inválida");

  const result = await db.prepare(
    `PRAGMA table_info("${table}")`
  ).all();

  return (result.results || []).map(c => c.name);
}

async function list(db, table) {
  const cols = await columns(db, table);
  return db.prepare(
    `SELECT * FROM "${table}" LIMIT 200`
  ).all();
}

async function insert(db, table, body) {
  const cols = await columns(db, table);

  const data = Object.entries(body).filter(([key, value]) =>
    cols.includes(key) &&
    key.toLowerCase() !== "id" &&
    value !== undefined
  );

  if (!data.length) {
    throw new Error("Nenhum campo válido para cadastro");
  }

  const names = data.map(([key]) => `"${key}"`).join(", ");
  const placeholders = data.map(() => "?").join(", ");
  const values = data.map(([, value]) =>
    typeof value === "object" ? JSON.stringify(value) : value
  );

  const result = await db.prepare(
    `INSERT INTO "${table}" (${names}) VALUES (${placeholders})`
  ).bind(...values).run();

  return {
    success: true,
    id: result.meta?.last_row_id ?? null
  };
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: cors });
    }

    try {
      if (!env.DB) {
        return response({
          success: false,
          error: "Banco D1 não vinculado. Verifique o binding DB."
        }, 500);
      }

      const url = new URL(request.url);
      const path = url.pathname.replace(/\/+$/, "");

      if (path === "/" || path === "/api/health") {
        return response({
          success: true,
          application: "Vai Precisar 23",
          database: "Conectado",
          tables: ["usuarios", "servicos", "vagas"]
        });
      }

      const routes = {
        "/api/usuarios": "usuarios",
        "/api/servicos": "servicos",
        "/api/vagas": "vagas"
      };

      const table = routes[path];

      if (!table) {
        return response({
          success: false,
          error: "Rota não encontrada"
        }, 404);
      }

      if (request.method === "GET") {
        const result = await list(env.DB, table);
        return response({
          success: true,
          data: result.results || []
        });
      }

      if (request.method === "POST") {
        const body = await request.json();

        if (!body || typeof body !== "object" || Array.isArray(body)) {
          return response({
            success: false,
            error: "Dados inválidos"
          }, 400);
        }

        const result = await insert(env.DB, table, body);

        return response(result, 201);
      }

      return response({
        success: false,
        error: "Método não permitido"
      }, 405);

    } catch (error) {
      return response({
        success: false,
        error: error.message || "Erro interno do servidor"
      }, 500);
    }
  }
};
