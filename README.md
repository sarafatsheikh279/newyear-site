# New Year 2027 - 3 Tier Project

User -> Nginx (80/443) -> Node.js app (3000) -> MariaDB (3306)

Create 3 Ubuntu instances on AWS: DB, App, Web.
Replace every `<...>` with your own value.

## Security Groups (inbound)

| Server | Port | Source |
|---|---|---|
| DB  | 3306 | App server private IP /32 |
| App | 3000 | Web server private IP /32 |
| Web | 80, 443 | 0.0.0.0/0 |
| All three | 22 | Your IP only |

Do not open 3306 or 3000 to 0.0.0.0/0.

## 1. Database server

    sudo apt update -y
    sudo apt install mariadb-server -y
    sudo systemctl enable --now mariadb

`/etc/mysql/mariadb.conf.d/50-server.cnf` : set `bind-address = <DB_PRIVATE_IP>`, then:

    sudo systemctl restart mariadb
    sudo mysql

Paste the contents of `schema.sql`, then run:

    CREATE USER 'nyuser'@'<APP_PRIVATE_IP>' IDENTIFIED BY '<STRONG_PASSWORD>';
    GRANT SELECT, INSERT ON newyeardb.* TO 'nyuser'@'<APP_PRIVATE_IP>';
    FLUSH PRIVILEGES;

## 2. App server

    sudo apt update -y
    sudo apt install nodejs npm git -y
    cd /opt
    sudo git clone https://github.com/<GITHUB_USERNAME>/newyear-site.git
    cd newyear-site
    sudo npm install

Create the `.env` file (`sudo nano /opt/newyear-site/.env`):

    DB_HOST=<DB_PRIVATE_IP>
    DB_USER=nyuser
    DB_PASSWORD=<STRONG_PASSWORD>
    DB_NAME=newyeardb
    ADMIN_PASSWORD=<LONG_ADMIN_PASSWORD>

Protect it: `sudo chmod 600 /opt/newyear-site/.env`

Create a service so the app keeps running after you close MobaXterm
(`sudo nano /etc/systemd/system/newyear.service`):

    [Unit]
    Description=New Year site
    After=network.target

    [Service]
    WorkingDirectory=/opt/newyear-site
    EnvironmentFile=/opt/newyear-site/.env
    ExecStart=/usr/bin/node server.js
    Restart=always
    DynamicUser=yes

    [Install]
    WantedBy=multi-user.target

Start it:

    sudo systemctl daemon-reload
    sudo systemctl enable --now newyear
    sudo systemctl status newyear
    curl -u admin:<ADMIN_PASSWORD> http://localhost:3000/admin

If you see "My messages (0)", the database is connected.

## 3. Web server (Nginx)

    sudo apt update -y
    sudo apt install nginx -y

`/etc/nginx/sites-available/default` : replace the whole content with:

    server {
        listen 80;
        server_name sssheikh.website;

        location / {
            proxy_pass http://<APP_PRIVATE_IP>:3000;
            proxy_http_version 1.1;
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
        }
    }

    sudo nginx -t
    sudo systemctl restart nginx

## 4. GoDaddy DNS

My Products > Domain > DNS: `A` record, Name `@`, Value `<WEB_PUBLIC_IP>`.
Edit the old `@` A record if there is one. This site will replace your old one on the domain.

Check: `nslookup sssheikh.website`

## 5. HTTPS (free, trusted certificate)

After DNS updates, on the web server:

    sudo apt install certbot python3-certbot-nginx -y
    sudo certbot --nginx -d sssheikh.website

A self-signed certificate shows a browser warning; a Certbot one does not.

## 6. Read your messages

Open `https://sssheikh.website/admin`, username `admin`, password = `ADMIN_PASSWORD`.
Log in only after HTTPS is set up, otherwise the password travels unencrypted.
