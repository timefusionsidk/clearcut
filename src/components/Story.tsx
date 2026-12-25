const QUESTIONS = [
  ['Is ClearCut free?', 'Yes. There is no account, trial or subscription. If the site ever shows ads, they will never block cutting or downloads.'],
  ['Which photos can I use?', 'JPG, PNG and WebP, up to 10 MB.'],
  ['Why does the first photo take longer?', 'Your browser has to fetch the AI model that finds the subject. It keeps the model afterwards, so later photos start straight away.'],
  ['Does it work on a phone?', 'Yes. Cutting, editing and saving all happen in the phone’s browser. On an iPhone the picture opens in a new tab: tap Share, then Save Image.'],
  ['Why did my photo fail?', 'Your device may have run short of memory, or the model could not be fetched. Close other tabs, check your connection, or try a smaller photo.'],
  ['Can I use the result commercially?', 'Your picture stays yours, and ClearCut claims no rights to it. Make sure you have the rights to every photo you use, including the one you put behind.'],
]

export function Story() {
  return (
    <>
      <section className="notes" aria-label="Good to know">
        <div>
          <h2>What cuts best?</h2>
          <p>People. The model was trained on portraits, so hair and shoulders come out cleanly. Pets and products are hit and miss, so expect to touch those up by hand.</p>
        </div>
        <div>
          <h2>A bit missing?</h2>
          <p>Open Touch up. Snip away what the scissors left behind, or stick back something they took. Zoom in for the fiddly parts.</p>
        </div>
        <div>
          <h2>Where does my photo go?</h2>
          <p>Nowhere. The scissors come to you: your browser fetches the model and does the cutting on your device. The photo is never uploaded or stored.</p>
        </div>
      </section>
      <section className="coupons" id="faq" aria-labelledby="faq-title">
        <h2 id="faq-title">Questions, ready to cut</h2>
        <div>
          {QUESTIONS.map(([question, answer]) => (
            <details key={question} name="faq">
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  )
}
