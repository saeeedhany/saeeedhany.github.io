FROM python:3.14-alpine
WORKDIR /app
COPY app.py inbox.html inbox.css inbox.js /app/
USER 1000:1000
EXPOSE 8080 8081
CMD ["python3", "-u", "/app/app.py"]
