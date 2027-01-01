# Testes de ponta a ponta contra emulador (somente local, dados fictícios)

Nunca usam Firebase de produção nem enviam mensagens. Requer Java, `firebase-tools@13`, Playwright.

1. Emuladores: `npx firebase emulators:start --only auth,firestore --project demo-dfl` (usa `firebase.r44-owner-only-emulator.json`).
2. App: `NEXT_PUBLIC_DFL_EMULATOR=1 NEXT_PUBLIC_FIREBASE_API_KEY=AIzaFake NEXT_PUBLIC_FIREBASE_APP_ID=1:1:web:1 NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=x.firebaseapp.com NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=1 NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-dfl NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=x.appspot.com npx next dev -p 3111`
3. `bash scripts/emulator-e2e/setup.sh` (conta de dono de teste + dados fictícios).
4. Cenários (cada um imprime/gera evidência; confira o Firestore do emulador na porta 8094):
   - `en07-concurrent-departure.cjs`: dois aparelhos iniciam a mesma rota ao mesmo tempo → uma única saída (`departure_operation_id` único, revisão 1); o segundo recebe "A rota foi atualizada…".
   - `en10-double-tap-prepare.cjs`: triplo toque em "Iniciar preparo" → `preparation_started_at` gravado uma vez, sem erros de página.
   - `en01-one-customer-auto-number.cjs`: dois pedidos manuais do mesmo cliente → 1 cliente; números `AAMMDD-001` e `-002`.
