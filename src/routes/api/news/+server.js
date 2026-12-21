export async function GET() {
  const data = await fetch('https://news.psychopy.org/news_items.json').then(
      resp => resp.json()
    ).then(
      async resp => {
        let output = [];

        for (let item of resp?.news || []) {
          output.push({
            date: item.date,
            importance: item.importance,
            url: item.url,
            content: await fetch("https://news.psychopy.org/items/" + item.url).then(resp => resp.text())
          })
        }
        
        return output
      }
    );

  return new Response(JSON.stringify(data), {
    headers: {
      'Content-Type': 'application/json'
    }
  });
}