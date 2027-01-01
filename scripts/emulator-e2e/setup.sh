curl -s -X POST "http://127.0.0.1:9098/identitytoolkit.googleapis.com/v1/projects/demo-dfl/accounts:batchCreate" -H 'content-type: application/json' -H 'Authorization: Bearer owner' -d '{"users":[{"localId":"zIfbMxD1SQNvtlX9y6YUsEz2TXC3","email":"dono@teste.local","emailVerified":true,"rawPassword":"teste1234","displayName":"Dono Teste"}]}' >/dev/null
python3 "$(dirname "$0")/seed.py" 2>/dev/null
