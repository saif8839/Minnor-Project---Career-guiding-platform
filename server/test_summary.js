
async function test() {
  const res = await fetch('http://localhost:5000/api/summary', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nodeIds: ['69fb6e680e25dbfa82c315b7', '69fb6e680e25dbfa82c315b9'] })
  });
  const data = await res.json();
  console.log(JSON.stringify(data, null, 2));
}
test();
