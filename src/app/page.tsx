import { ShelfCheckApp } from "@/components/ShelfCheckApp";

export default function Home() {
  return (
    <div className="page">
      <header className="top">
        <span className="wordmark">ShelfCheck</span>
        <span className="note">Crowd-reported stock</span>
      </header>

      <main>
        <section className="hero">
          <h1>Know it’s on the shelf before you walk there.</h1>
          <p className="lede">
            Search a medicine to see which nearby pharmacies have reported it in stock,
            and how recently.
          </p>
        </section>

        <ShelfCheckApp />
      </main>

      <footer className="foot">
        <p>
          Reports expire after 6 hours, so an old report never looks current. Two people
          agreeing makes a status likely, and a pharmacy’s own confirmation counts for
          more. You can report each medicine at each store once every 2 hours.
        </p>
        <p>
          ShelfCheck shows availability only. It does not sell medicines, and it is not
          medical advice. For prescription medicines, carry a valid prescription and ask
          the pharmacist before switching brands.
        </p>
      </footer>
    </div>
  );
}
