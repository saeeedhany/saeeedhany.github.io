FROM python:3.14-alpine
WORKDIR /app
COPY app.py /app/app.py
USER 1000:1000
EXPOSE 8080 8081
CMD ["python3", "-u", "/app/app.py"]
