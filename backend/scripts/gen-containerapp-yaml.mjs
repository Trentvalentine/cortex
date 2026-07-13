import fs from "fs";
import { execSync } from "child_process";

const envPath = new URL("../.env", import.meta.url);
const blobPath = new URL("../.deploy-blob-url.txt", import.meta.url);
const outPath = new URL("../containerapp.yaml", import.meta.url);

const env = Object.fromEntries(
  fs
    .readFileSync(envPath, "utf8")
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    }),
);

const blobUrl = fs.readFileSync(blobPath, "utf8").trim();
const envId = execSync(
  "az containerapp env show -n cortex-staging-cae -g cortex-staging-rg --query id -o tsv",
  { encoding: "utf8" },
).trim();

const startCmd =
  'apk add --no-cache curl tar >/dev/null && mkdir -p /app && curl -fsSL "$PACKAGE_URL" -o /tmp/app.tgz && tar -xzf /tmp/app.tgz -C /app && cd /app && exec node dist/index.js';

// YAML: quote secrets carefully
function q(s) {
  return JSON.stringify(s);
}

const yaml = `location: westus2
type: Microsoft.App/containerApps
properties:
  managedEnvironmentId: ${envId}
  configuration:
    activeRevisionsMode: Single
    ingress:
      external: true
      targetPort: 8787
      transport: auto
      allowInsecure: false
    secrets:
      - name: package-url
        value: ${q(blobUrl)}
      - name: supabase-url
        value: ${q(env.SUPABASE_URL)}
      - name: supabase-service-role-key
        value: ${q(env.SUPABASE_SERVICE_ROLE_KEY)}
      - name: cortex-api-key
        value: ${q(env.CORTEX_API_KEY)}
  template:
    containers:
      - name: cortex-api
        image: node:22-alpine
        resources:
          cpu: 0.5
          memory: 1Gi
        env:
          - name: PORT
            value: "8787"
          - name: HOST
            value: "0.0.0.0"
          - name: PACKAGE_URL
            secretRef: package-url
          - name: SUPABASE_URL
            secretRef: supabase-url
          - name: SUPABASE_SERVICE_ROLE_KEY
            secretRef: supabase-service-role-key
          - name: CORTEX_API_KEY
            secretRef: cortex-api-key
        command:
          - /bin/sh
          - -c
          - ${q(startCmd)}
    scale:
      minReplicas: 1
      maxReplicas: 3
`;

fs.writeFileSync(outPath, yaml);
console.log("wrote", outPath.pathname, "envId", envId.slice(0, 40) + "...");
