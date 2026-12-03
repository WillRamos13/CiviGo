const test = require("node:test");
const assert = require("node:assert/strict");
// Pure provider contract tests inject an unlimited fixture reservation. Durable
// reservation and concurrency are exercised against local PostgreSQL separately.
const providers = {
  ...require("../src/lib/providers"),
  ...require("../src/lib/guarded-ai").createGuardedAi({ reserve: async () => true }),
};
const keys = [
  "NODE_ENV",
  "AI_API_KEY",
  "OPENAI_API_KEY",
  "AI_MODEL",
  "AI_REPORT_MODEL",
  "AI_CHAT_MODEL",
  "AI_REPORT_MAX_OUTPUT_TOKENS",
  "AI_BASE_URL",
  "AI_TIMEOUT_MS",
  "FIREBASE_PROJECT_ID",
  "RESEND_API_KEY",
  "EMAIL_FROM",
  "MERCADOPAGO_ACCESS_TOKEN",
  "MERCADOPAGO_WEBHOOK_SECRET",
  "PAYMENTS_ENABLED",
  "PAYMENTS_MODE",
  "PREMIUM_PRICE_PEN_CENTS",
  "PUBLIC_APP_URL",
  "PUBLIC_API_URL",
];
async function isolated(work) {
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  const previousFetch = global.fetch;
  for (const k of keys) delete process.env[k];
  try {
    await work();
  } finally {
    global.fetch = previousFetch;
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
}

test("Los proveedores ausentes declaran su estado y no inventan envíos ni evaluaciones", () =>
  isolated(async () => {
    global.fetch = async () => {
      throw new Error("No debe invocarse ninguna red");
    };
    assert.equal(providers.services().ia.configurado, false);
    assert.equal(providers.services().correoGoogle.configurado, false);
    assert.equal(providers.services().correo.configurado, false);
    assert.equal(
      await providers.evaluateReport(
        { descripcion: "Ensayo" },
        { nombre: "Incendio", slug: "incendio" },
      ),
      null,
    );
    assert.equal(await providers.assist("Ayuda", {}), null);
    assert.equal(
      await providers.sendEmail(
        "fixture@tests.local",
        "Ensayo",
        "<p>Ensayo</p>",
      ),
      false,
    );
    assert.equal(providers.requestPhone, undefined);
    assert.equal(providers.checkPhone, undefined);
  }));

test("el estado público y el diagnóstico reflejan el checkout sin publicar credenciales", () =>
  isolated(async () => {
    const { createPaymentService } = require("../src/lib/payments");
    const { integrationChecklist } = require("../src/lib/integrations");
    const service = createPaymentService({ db: {} });
    Object.assign(process.env, {
      PAYMENTS_ENABLED: "true", PAYMENTS_MODE: "production",
      MERCADOPAGO_ACCESS_TOKEN: "fixture-seller", MERCADOPAGO_WEBHOOK_SECRET: "fixture-signing",
      PUBLIC_APP_URL: "https://web.example.invalid", PUBLIC_API_URL: "https://api.example.invalid",
    });
    function check(available) {
      const status = providers.services().pagos;
      assert.equal(status.configurado, available);
      assert.equal(service.catalog().habilitado, available);
      const admin = integrationChecklist();
      assert.equal(admin.proveedores.find((provider) => provider.id === "pagos").configurado, available);
      assert.doesNotMatch(JSON.stringify([status, admin]), /fixture-seller|fixture-signing/);
      return status;
    }
    assert.equal(check(true).demo, false);
    process.env.PAYMENTS_MODE = "test";
    assert.equal(check(true).demo, true);
    process.env.PUBLIC_APP_URL = "http://app.example.invalid";
    check(false);
    process.env.PREMIUM_PRICE_PEN_CENTS = "invalid";
    assert.equal(providers.services().pagos.configurado, false);
    assert.match(integrationChecklist().pagos, /desactivados/);
  }));

test("El adaptador IA valida gravedad, tipos propuestos y respuestas dañadas", () =>
  isolated(async () => {
    process.env.AI_API_KEY = "fixture-token-without-provider";
    let content;
    global.fetch = async (url, options) => {
      const request = JSON.parse(options.body);
      assert.equal(request.store, false);
      assert.equal(url, "https://api.openai.com/v1/responses");
      assert.equal(request.text?.format?.type, "json_schema");
      assert.equal(request.model, "gpt-6.1-sol");
      assert.equal(request.max_output_tokens, 4096);
      assert.deepEqual(request.reasoning, { effort: "medium" });
      return {
        ok: true,
        json: async () => ({
          status: "completed",
          output: [
            {
              type: "message",
              role: "assistant",
              content: [{ type: "output_text", text: content }],
            },
          ],
        }),
      };
    };
    const input = {
      descripcion: "Dato de prueba, no un hecho real",
      fechaEvento: new Date(),
    };
    content = JSON.stringify({
      gravedad: 4,
      posibleFalso: true,
      motivo: "Revisar",
      emergenciaActiva: false,
      tipoPropuesto: {
        nombre: "Estructura dañada",
        categoriaSlug: "infraestructura",
      },
    });
    const ordinary = await providers.evaluateReport(input, {
      nombre: "Incendio",
      slug: "incendio",
    });
    assert.equal(ordinary.gravedad, 4);
    assert.equal(ordinary.posibleFalso, true);
    assert.equal(ordinary.tipoPropuesto, null);
    assert.equal(
      (
        await providers.evaluateReport(input, {
          nombre: "Otro incidente",
          slug: "otro",
        })
      ).tipoPropuesto.nombre,
      "Estructura dañada",
    );
    for (const invalid of [
      "JSON roto",
      JSON.stringify({ gravedad: 6 }),
      { unsafe: "object" },
      JSON.stringify({ gravedad: "4" }),
    ]) {
      content = invalid;
      assert.equal(
        await providers.evaluateReport(input, {
          nombre: "Incendio",
          slug: "incendio",
        }),
        null,
      );
    }
    global.fetch = async () => {
      throw new Error("Proveedor no disponible");
    };
    assert.equal(
      await providers.evaluateReport(input, {
        nombre: "Incendio",
        slug: "incendio",
      }),
      null,
    );
  }));

test("Resend conserva recordatorios sin adaptadores de verificación telefónica", () =>
  isolated(async () => {
    process.env.RESEND_API_KEY = "fixture-resend";
    process.env.EMAIL_FROM = "CiviGo <fixture@tests.local>";
    global.fetch = async (url, options) => {
      assert.equal(url, "https://api.resend.com/emails");
      assert.deepEqual(JSON.parse(options.body).to, ["fixture@tests.local"]);
      return { ok: true, json: async () => ({ id: "fixture-mail" }) };
    };
    assert.equal(
      await providers.sendEmail(
        "fixture@tests.local",
        "Ensayo",
        "<p>Ensayo</p>",
      ),
      true,
    );
    global.fetch = async () => ({
      ok: false,
      status: 503,
      json: async () => ({}),
    });
    assert.equal(
      await providers.sendEmail(
        "fixture@tests.local",
        "Ensayo",
        "<p>Ensayo</p>",
      ),
      false,
    );
    assert.ok(!JSON.stringify(providers.services()).includes("fixture-token"));
  }));
