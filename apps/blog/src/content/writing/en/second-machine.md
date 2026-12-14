---
title: "The Second Machine"
date: 2026-12-14
lang: en
tags: [homelab, linux, setup]
description: "An old laptop that never turns off now blocks ads for every device I own, gives me a private network that follows me, runs the small backend behind this website, tells my phone when something is wrong, and shows all of it on one page that looks like my desktop."
---
I have an old HP laptop called chips. Its screen is tired, its battery is gone, and it has an i3 from 2015 with less than 4 GB of RAM. For a while it just sat there plugged in, receiving backups from my desktop. This post is about turning it into something I actually use every day, without buying anything.

At the end of it, chips does six things:

1. blocks ads and trackers for every device I own, at home or not
2. puts all my devices on one private network, wherever they are
3. lets my phone browse through my home connection on public WiFi
4. runs the questions box and the visitor counter on this website
5. sends a notification to my phone when something goes wrong, here or on my sites
6. shows all of it on one page that looks like the rest of my desktop

![the dashboard on a normal day](/photos/second-machine/dashboard.png)

Nothing here needs a fast machine. All seven services together use under 300 MB of RAM and almost no CPU. If you have an old laptop in a drawer, you can do all of this.

## 1 the machine

chips runs Void Linux. Void uses runit instead of systemd, so services live in `/etc/sv` and you turn one on by linking it into `/var/service`. It is small, it boots fast, and it stays out of the way, which is what you want from a machine you never look at.

A laptop as a server has two quirks. The first is the lid: closing it should not put the machine to sleep. The second is the battery. Mine is dead and removed, so chips only knows it has a charger, and a power cut turns it off like any desktop. If yours still has a battery, that is a free UPS.

It also needs a fixed address on the home network. I reserved one for its WiFi MAC address in the router, so it always gets the same local IP. Everything else in this post talks to it by name instead.

Docker is the only thing installed on the host besides Tailscale:

```sh
sudo xbps-install -S docker docker-compose tailscale
sudo ln -s /etc/sv/docker /var/service/
sudo ln -s /etc/sv/tailscaled /var/service/
sudo usermod -aG docker "$USER"
```

## 2 one folder, one file

Every service lives in `~/services`, and one compose file describes all of them. That folder is the whole server. If the disk died, a copy of it and `docker compose up -d` would bring everything back.

```
~/services
├── compose.yaml
├── adguard/      config and stats
├── syncthing/    config and keys
├── ntfy/         message cache
├── watchdog/     my own small script
├── glance/       the dashboard and its styles
├── api/          the website's questions and visitors
└── tunnel/       the one door to the internet
```

```yaml
services:
  adguardhome:
    image: adguard/adguardhome:latest
    network_mode: host
    restart: unless-stopped

  syncthing:
    image: syncthing/syncthing:latest
    network_mode: host
    restart: unless-stopped

  ntfy:
    image: binwiederhier/ntfy:latest
    command: serve
    ports:
      - "2586:8080"

  watchdog:
    build: ./watchdog
    ports:
      - "127.0.0.1:8090:8090"
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock

  glance:
    image: glanceapp/glance:latest
    network_mode: host

  api:
    build: ./api
    network_mode: host
    environment:
      - PUBLIC_HOST=127.0.0.1

  tunnel:
    image: cloudflare/cloudflared:latest
    network_mode: host
    command: tunnel --no-autoupdate run
```

*compose.yaml, trimmed to the parts that matter*

AdGuard and Syncthing use the host network. AdGuard has to answer DNS on port 53 for real clients, and Syncthing finds devices on the local network with broadcasts, both of which are painful through Docker's own networking. Glance, the api and the tunnel use it for the opposite reason: they talk to each other on `127.0.0.1`, an address nothing outside chips can reach. ntfy and the watchdog stay in Docker's network and publish only the one port they need.

## 3 tailscale: one network that follows you

This is the part that makes everything else useful. Tailscale puts your devices on a private network of their own, encrypted end to end, that works the same at home, at a café, or on mobile data. There are no ports to open on the router, and none of it is exposed to the internet.

Once every device is signed in, chips is just `chips`, from anywhere. MagicDNS handles the names, so `http://chips:8080` works on my phone on 4G the same way it does on my desk.

The three settings that matter live in the Tailscale admin console:

1. **MagicDNS on**, so devices have names
2. **DNS override** pointing at chips, so every device on the network asks chips for addresses (this is what makes the ad blocking in the next section follow me everywhere)
3. **Key expiry off for chips**. Device keys expire after a few months by default. On a laptop that is a good idea. On the one machine every other device depends on for DNS, it is a quiet way to break the whole network one day.

### the exit node

An exit node lets another device send all its traffic through chips. On public WiFi, my phone looks like it is browsing from home, and the café network only sees encrypted traffic going to one place.

The machine has to be allowed to forward packets first:

```sh
printf 'net.ipv4.ip_forward = 1\nnet.ipv6.conf.all.forwarding = 1\n' \
  | sudo tee /etc/sysctl.d/99-tailscale.conf
sudo sysctl -p /etc/sysctl.d/99-tailscale.conf
sudo tailscale set --advertise-exit-node
```

Then approve it in the admin console, and pick it in the Tailscale app on the phone when you want it.

### https without a domain

`tailscale serve` gives a service a real HTTPS address with a valid certificate, on a name that only your devices can reach:

```sh
sudo tailscale serve --bg 8080
```

The dashboard is now at `https://chips.<your tailnet>.ts.net`, which matters on a phone: browsers only let you install a page to the home screen as an app over HTTPS.

## 4 adguard home: ads blocked for everything

AdGuard Home is a DNS server that refuses to answer for ad and tracking domains. When an app asks where `ads.example.com` is, it gets nothing back, so the ad never loads. It works for every app on every device, including the ones where you can't install a blocker, like smart TVs and other people's phones on your WiFi.

Because the tailnet sends all DNS to chips, it blocks for my phone on mobile data too, not just at home.

Two settings made it feel faster than having no blocker at all:

```yaml
dns:
  upstream_dns:
    - https://dns.quad9.net/dns-query
    - https://cloudflare-dns.com/dns-query
  fallback_dns:
    - 9.9.9.9
    - 1.1.1.1
  cache_optimistic: true
  enable_dnssec: true
```

*adguard/conf/AdGuardHome.yaml, the parts I changed*

**Optimistic cache** answers straight from the cache even when an entry has expired, and refreshes it in the background. Most lookups end up taking a few milliseconds. **Fallback DNS** covers the moment the main upstream is slow, so one hiccup on chips's WiFi doesn't turn into a page that hangs.

One thing surprised me. On my network the most blocked domain, by far, is a Spotify analytics address: about 40% of everything blocked. The app keeps retrying when it is refused. Music plays fine, it just never gets to report what I'm listening to.

For devices that can't run Tailscale, the router can hand out chips as the DNS server instead. Then everything on the home WiFi is covered too.

## 5 ntfy: the server can talk to you

A server you never look at needs a way to tell you something is wrong. ntfy is a tiny push notification server: send a POST to a URL and every phone subscribed to that topic gets a notification.

```sh
curl -d "hello from chips" http://chips:2586/chips
```

On the phone, install the ntfy app, add `http://chips:2586` as a server and subscribe to the topic. Since it runs on chips and only my devices can reach chips, nobody else can read or send these messages.

I use two topics: `chips` for the machine and the sites, and `ask` for new questions from this website.

## 6 a watchdog of my own

ntfy can deliver alerts, but something has to decide when to send them. The usual answer is a monitoring stack with a database and a dozen settings. For one machine and a handful of services, that is more to maintain than the thing it watches. So the watchdog is one Python file with no dependencies, about 640 lines, in a container next to the others.

```dockerfile
FROM docker:cli
RUN apk add --no-cache python3
COPY watchdog.py /watchdog.py
CMD ["python3", "-u", "/watchdog.py"]
```

*watchdog/Dockerfile, all of it*

It reads the Docker socket and a few files from the host, and sends a notification when:

1. chips boots, with how long it was off
2. anyone logs in over SSH, with who, from where, and when
3. a container stops, and again when it comes back
4. the disk is over 90% full
5. the CPU gets hotter than 85°C
6. one of my websites is down or broken

Every Friday morning it also pulls new images, restarts what changed, and cleans up old ones, then tells me it did.

The container check is the part I'm happiest with, because it doesn't need a list of what should be running. It asks compose:

```python
expected = set(compose("config", "--services").stdout.split()) - {SELF}
for name in expected | set(current):
    c = current.get(name)
    if c is None:
        problem = "missing"
    elif c["State"] != "running":
        problem = c["State"]
    ...
    if problem:
        self.bad_counts[name] = self.bad_counts.get(name, 0) + 1
        if self.bad_counts[name] >= 2 and name not in self.alerted:
            notify(f"{name} is down", f"{name} on chips is {problem}.")
```

*watchdog/watchdog.py, the container check trimmed*

A service has to be down for two checks in a row before I hear about it, so a restart during an update doesn't wake me up. Adding a service to the compose file is enough for it to be watched. When I added the api and the tunnel later, I didn't touch the watchdog at all.

The SSH alert reads `/var/log/wtmp` directly, the same file `last` reads. It costs nothing and means I'd know within a minute if anyone but me ever got in.

### checking the websites too

Every five minutes the watchdog also fetches each of my sites. A page that answers is not enough: it reads the page, finds its stylesheets and scripts, and fetches those as well. An empty file counts as broken.

```python
empty = []
for ref in sorted(set(ASSET_REF.findall(body.decode("utf-8", "replace")))):
    asset = urllib.parse.urljoin(url, ref)
    if urllib.parse.urlsplit(asset).netloc != host:
        continue
    if not fetch(asset)[1].strip():
        empty.append(asset.rsplit("/", 1)[-1])
```

*watchdog/watchdog.py, the site check trimmed*

That rule comes from a real bad night. After a deploy, the host served some files with nothing in them. Every page answered with 200, so a normal uptime check said all was fine, while the blog loaded without its styles and the feed was empty. Now that shows up on the dashboard and on my phone within ten minutes.

The watchdog serves a small JSON summary of all of this, on chips only. That is what the dashboard reads, so the dashboard and the alerts always agree.

## 7 syncthing: files between my own devices

Syncthing keeps folders in sync between devices directly, with no cloud in the middle. chips is the one that is always on, so a phone and a tablet that are never awake at the same time still end up with the same files: each one syncs with chips whenever it can.

Pairing is just exchanging device IDs, which the Android app can do by scanning a QR code. The dashboard shows each paired device and whether it is connected, which is how I noticed the tablet had paired but never actually shared a folder.

## 8 the website's backend

My website is static: plain pages on GitHub Pages, no server of their own. Two things on it need one anyway. The front door has an "ask me anything" box, and a small counter of how many people visited today.

Both live in one Python file on chips, about 600 lines with no packages, and one SQLite database. A question comes in, gets stored, and my phone gets a notification on the `ask` topic. I answer from the dashboard, and published answers show up on the site.

The visitor counter counts people without keeping who they were. Each visit is turned into a hash with a salt that only exists in memory and changes every day, and the hashes from the day before are deleted at midnight. The number is real, but there is nothing in the database that could say who visited, even to me.

### the one door to the internet

For the site to reach the api, something on chips has to be public. Opening a port on the home router would put the whole machine one mistake away from the internet. A Cloudflare tunnel works the other way around: a small container on chips connects out to Cloudflare, and Cloudflare sends requests for `api.saeed.cool` back through that connection. Nothing at home listens for the internet, and no router port is open.

The tunnel has exactly one route, to the api's public port, and anything else gets a 404. The api itself is split in two: the public half only takes questions and lists published answers, and the half where I answer them listens on `127.0.0.1` and is reachable only from my tailnet.

## 9 glance: one page for all of it

Glance is a dashboard you configure with a YAML file. It has widgets for server stats, service checks, AdGuard and RSS, and a `custom-api` widget that renders any JSON with a small template. That is what reads the watchdog and the api.

The default look is fine, but it looked like a website, and the rest of my machine doesn't. My desktop is dwm, st and tmux, all in one monospace font, with a theme script that recolors every program at once. I wanted chips's page to feel like one more window on that desktop.

![the same page on a phone, installed to the home screen](/photos/second-machine/dashboard-phone.png)

Four ideas got it there.

**Frames, not cards.** Each section is an open outline with its title set into the top border, the way btop and tmux draw panes. No fills, no shadows. It reads as one surface divided into parts instead of a stack of floating boxes.

```css
.widget-content:not(.widget-content-frameless) {
  background: transparent;
  box-shadow: none;
  border-color: var(--color-widget-content-border);
}

.widget-header {
  position: absolute;
  top: -0.95rem;
  left: 1.2rem;
  padding: 0 0.7rem;
  background: var(--color-background);
}
```

*glance/assets/user.css*

**A status bar at the top.** The header works like my dwm bar: the state of everything on the left, small readings on the right, the machine on one row and the website on the one below. The headline picks the most important thing. A problem comes first and says what is wrong. Then a question waiting for an answer, which you can click to jump to it. Otherwise it says "All good". You can read it from across the room.

![the same page when the blog serves an empty file](/photos/second-machine/dashboard-problem.png)

**Three columns, three jobs.** The machine on the left, the website in the middle (questions, then site checks and the newest blog posts), the network on the right. When I look for something, I already know which side it is on.

**Color means something.** The accent is for titles and for things you can open. Green is fine, red is broken. Headlines in feeds stay in the normal text color, and only turn the accent color when you hover them. If everything were the accent color, the accent would mean nothing.

### it follows the desktop theme

My dotfiles have a `theme` command that rewrites the colors of every program from one file. I added Glance as one more target: it converts the theme's colors to the HSL values Glance wants, writes a small file, and copies it to chips over SSH.

```sh
render_glance() {
  cat > "$CACHE/glance.yml" <<GLANCE
theme:
  background-color: $(glance_hsl "$bg")
  primary-color: $(glance_hsl "$accent")
  positive-color: $(glance_hsl "$green")
  negative-color: $(glance_hsl "$red")
  custom-css-file: /assets/user.css
GLANCE
}
```

*lib/targets/glance.sh, trimmed*

Glance reloads the file on its own. Switching my desktop theme recolors the page on my phone a second later. If chips is off, the theme command says so and moves on, and it gets the new colors next time.

### making it hold up later

A dashboard looks balanced the day you make it, and then you add three RSS feeds and it doesn't. Before calling it done, I added a throwaway page with every widget I might add later (RSS lists and cards, Reddit, Hacker News, YouTube, bookmarks, releases) and screenshotted it collapsed and fully expanded. That found four things that broke the style: "show more" buttons sat on a lighter band, every feed headline was the accent color, card widgets had their titles floating on top of the cards, and the AdGuard "top blocked domains" toggle filled in like a button. All four are fixed in the stylesheet, so anything I add later inherits the look without extra work.

One more lesson came from the blog panel. Glance fetches feeds itself, and from my home connection a secure request to GitHub Pages takes up to two seconds, long enough to make the page feel slow. So the Sites and Blog panels never reach the internet. They read what the watchdog already fetched on its five minute round, and the page loads instantly.

## 10 locking it down

A machine that everything depends on is worth a few minutes of care.

**SSH only with keys, only from my own networks:**

```
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
AllowUsers you@100.64.0.0/10 you@fd7a:115c:a1e0::/48 you@192.168.0.0/16
```

*/etc/ssh/sshd_config.d/*

The two odd ranges are the addresses Tailscale gives out, so SSH answers from the tailnet and the home network and nowhere else. Combined with the login alerts, I'd know about any login.

**One public thing, and only one.** The api's public port listens on `127.0.0.1`, so the only way to it from outside is the tunnel. That also matters for its rate limit of three questions an hour: behind the tunnel, it trusts the visitor address Cloudflare passes along. If the port were open to the network, anyone could fake that address and skip the limit. The two settings only make sense together, and the README on chips spells that out next to them.

**Checking from the outside.** I scanned my desktop from chips, the way another device on the network would see it, and it had things open I never meant to share: a database and a music daemon listening on every interface, and LLMNR, an old Windows name protocol, answering anyone who asked. All three now listen only locally or are off, and that fix lives in my dotfiles' install script, so a fresh install of my desktop starts that way.

**Docker on the desktop listens locally by default.** Docker publishes ports on every interface unless told otherwise, so any dev database I start would be visible to whatever WiFi the laptop is on. One line fixes it for every container:

```json
{ "ip": "127.0.0.1" }
```

*/etc/docker/daemon.json*

chips is the opposite case: its dashboard and ntfy are meant to be reached by my other devices, so they stay published, and the tailnet is how those devices get there.

## 11 what it costs

```
$ docker stats --no-stream --format '{{.Name}} {{.MemUsage}}'
adguardhome 147.2MiB
syncthing 27.07MiB
api 25.54MiB
tunnel 22.09MiB
watchdog 15.99MiB
ntfy 14.79MiB
glance 9.152MiB
```

About 260 MB of RAM for all seven, almost no CPU, and a few watts. The old laptop was already plugged in doing nothing. Now it's the most useful machine I own after the one I'm typing on, and the website you are reading this on leans on it too.

Next is moving my Git repositories onto it, with a page of my own to browse them. That gets its own post.
