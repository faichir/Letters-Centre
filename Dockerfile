FROM node:20

RUN apt-get update && apt-get install -y libreoffice libreoffice-writer fonts-dejavu && apt-get clean

WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

EXPOSE 10000
CMD ["npm", "run", "start"]
